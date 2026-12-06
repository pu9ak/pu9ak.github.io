---
layout: essay
essay: speculative_decoding
permalink: /essays/speculative-decoding/
started: December 2026
---

## Why can checking be faster than generating?

When a language model generates text, it runs once to get the probabilities for the next token. It samples a token from those probabilities, adds it to the text so far, and runs again. The second run needs the result of the first. If much of the time in each run goes to reading the model's weights from GPU memory, the GPU pays that cost again for every token.

Suppose a smaller model goes first and guesses three tokens. The large model now knows what prefix to use when scoring each guess. To score the third guess, for instance, it uses the original text followed by the first two guesses. It can compute all three sets of probabilities in one pass. That pass does more arithmetic than a single-token pass, but it can reuse the weights across positions. If enough guesses hold up, the time saved on weight reads pays for the draft. [Zhang and Kanna's tutorial walks through the two decoding loops in Figure 1.](https://neurips2026-speculative-decoding.vercel.app/#:~:text=Why%20is%20it%20faster%20than%20the%20vanilla%20model%20decoding)

## What does it mean for a guess to hold up?

Say there are only two possible next tokens, A and B. The draft model proposes A 80% of the time. The large model, which I'll call the target, would sample A only 60% of the time. We can get A down to 60% by keeping three out of every four A proposals. The draft already gives B the other 20%, and we need B to come out 40% of the time. We keep every B proposal and use B each time we reject A. That gives B the missing 20 percentage points.

The same calculation works with a whole vocabulary. If the draft gives a token probability `q` and the target gives it probability `p`, we keep a proposal for that token with probability `min(1,p/q)`. The draft then supplies `min(p,q)` of the probability we need for that token. When we reject a proposal, we sample a replacement, giving each token weight equal to its shortfall `max(0,p-q)`. Across the vocabulary, the total shortfall is exactly the probability of rejecting a proposal, so each token gets back precisely the probability it was missing. [Figure 2 in the tutorial animates the correction.](https://neurips2026-speculative-decoding.vercel.app/#:~:text=Rejection%20sampling%3A%20why%20it%27s%20statistically%20lossless)

We check the guesses in order. As soon as we reject one, we emit the replacement and start drafting again, because the remaining guesses were made with the rejected token in their prefix. If every guess is accepted, we can sample one more token directly from the target using probabilities from the same pass. Each emitted token has the target's next-token distribution given the text emitted so far, so the whole continuation has the same distribution as it would under ordinary sampling. This is what I mean by *lossless*. A better draft makes each pass more likely to yield several tokens, while the correction is what keeps their probabilities right. [Leviathan, Kalman, and Matias derive the guarantee in the original paper.](https://arxiv.org/abs/2211.17192)

## How often does the GPU get to decode?

So far I've treated the GPU as if it had one request to finish. Now suppose I'm already getting an answer when someone else sends in a long document. The server first has to process their prompt and save the attention keys and values in a KV cache so it can reuse them during generation. This is *prefill*. It can process many prompt tokens at once, but while the GPU spends time on that work, my next decode step has to wait.

Eric Zhang gives a way to work out how much that wait costs. Take four GPUs, each spending three quarters of its time on prefill and one quarter on decode. If a decode step takes 10 ms on the GPU, a request gets a step every 40 ms on average. Now give three GPUs to prefill and one to decode. That one GPU can run a decode step every 10 ms. If the decode batch size stays the same and moving the KV cache between workers is cheap enough, all four GPUs together can still serve the same number of requests per second. Each response spends a quarter as long in decode, so a quarter as many requests need to be decoding at once. [Zhang's time-sharing argument](https://ss.ekzhang.com/p/inference-routing#:~:text=The%20time%2Dsharing%20argument%20for%20PD)

This is prefill–decode disaggregation. How well it works depends on how much time the two stages were spending on the same GPUs, and on how much it costs to hand the KV cache over. Where the cache already lives matters too. When a coding agent sends a follow-up after a tool call, most of its prompt may be the same as last time. A router can send it back to the worker that has already processed that prefix, or send it to a less busy worker that may have to process it again. At the same incoming token rate, a cache hit rate that falls from 95% to 90% doubles the number of input tokens the fleet actually has to prefill. [Zhang's discussion of cache locality and routing](https://ss.ekzhang.com/p/inference-routing#:~:text=Geography%20and%20cache%20locality)

Speculative decoding changes how many tokens we get out of each target-model pass. Disaggregation changes how often the GPU gets to run that pass. If I wanted to measure what speculation bought me on a shared server, I'd track time to first token, time per output token, and output tokens per second per GPU, with prompt length, cache hit rate, and concurrency reported alongside them. A throughput number that adds input, cached input, and output tokens together can change just because the workload changed. [Zhang's discussion of inference benchmarks](https://ss.ekzhang.com/p/inference-routing#:~:text=This%20is%20a%20total%20token%20throughput%20chart)

## References

- Lily Zhang and Madison Kanna. [Speculative Decoding: How It Evolved, When It Stays Lossless, and What's Next](https://neurips2026-speculative-decoding.vercel.app/). NeurIPS 2026 Education Track tutorial.
- Eric Zhang. [Inference Routing](https://ss.ekzhang.com/p/inference-routing). *Software Notes*, 2026.
- Yaniv Leviathan, Matan Kalman, and Yossi Matias. [Fast Inference from Transformers via Speculative Decoding](https://arxiv.org/abs/2211.17192). ICML 2023.
