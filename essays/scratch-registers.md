---
layout: essay
essay: scratch_registers
permalink: /essays/scratch-registers/
started: December 2026
---

## Where a GPU thread keeps its state

An NVIDIA GPU is made up of streaming multiprocessors, or SMs. When we launch a kernel, the GPU assigns its thread blocks to SMs. Inside each SM, the hardware schedules threads in groups of 32 called warps. Each thread has its own register values, even when the threads in a warp are executing the same instruction. A thread block also has shared memory its threads can use to exchange data. Global memory is available across the device.

The registers come out of a fixed budget. On the A100, each SM has 65,536 32-bit registers. The kernel's register count helps determine how many thread blocks can fit on an SM at once. If registers are the limiting resource, increasing the count can leave room for fewer resident warps and give the SM less work to switch to when a warp is waiting on memory. [NVIDIA's Ampere tuning guide](https://docs.nvidia.com/cuda/archive/12.6.1/ampere-tuning-guide/index.html#occupancy)

## Where does a memory check put its temporaries?

In Fence, we add checks to compiled GPU kernels so that a bad memory operation can be stopped before it becomes a fault that affects other programs on the GPU. By the time we get a kernel, the compiler has already assigned its registers. We work on the cubin, the compiled GPU binary, and rewrite SASS, the machine instructions the GPU actually runs. On Ampere, each instruction takes up 16 bytes. We replace the memory instruction with a branch to a short sequence elsewhere in the kernel. That sequence checks the address, executes the original instruction when allowed, and jumps back.

To do the check, we might need two adjacent registers for a 64-bit address and a predicate register to hold the result of a comparison. We can borrow a register if its old value is dead at that point, meaning no path through the original code will read that value before overwriting it. For a value that is still live, we can save it and restore it before the original code needs it. For instance, a guard that borrows a live predicate can save it in a general-purpose scratch register. One such scratch register can serve several checks in the same kernel because each check finishes using it before control returns to the original code.

## Growing the kernel's register allocation

When the guard needs fresh registers, we can choose them above the range the original kernel could use and raise the register count to make them available. That gives us temporary storage without changing the original register assignments. But the first register we can add depends on how the binary's declared count maps to usable register numbers.

One of our early experiments made that distinction concrete. A compiled matrix-multiply kernel declared 226 registers. We tried writing to `R226` after raising the count to 227, and the kernel failed at launch. It also failed at 228. At 229 it ran and reproduced the original result bit for bit. In the rewriter's register-count model, a count of 226 permits registers through `R223`. The cheaper choice for a single scratch register is therefore `R224`, which needs a count of 227. Small kernels have a separate wrinkle in that model: the usable range is calculated with a minimum count of 16.

The count lives in two places in the cubin: the kernel's code-section header and its register-count entry in the module's NVIDIA metadata. We update both. We also account for register pairs when calculating how far to raise the count. If the check needs a 64-bit address pair, the first register has to be even-numbered, so the next free register may have to be skipped.

I think of register growth as the fallback for a check that needs more room than the compiled kernel can lend it. A dead register costs us no extra allocation. A saved register costs instructions, and a spill to a local slot adds memory traffic. A fresh register costs space on the SM for every thread in the kernel, even though the check only uses it briefly. The job of the rewriter is to give the check enough room to run while keeping that cost as small as it can.

## References

- *Fence: Safe Dynamic Spatial Sharing for GPUs*. OSDI ’27 submission, §5 and Figure 4.
- NVIDIA. [Ampere GPU Architecture Tuning Guide](https://docs.nvidia.com/cuda/archive/12.6.1/ampere-tuning-guide/index.html).
