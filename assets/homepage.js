document.querySelectorAll('#venn a').forEach(link => {
  link.addEventListener('click', () => {
    const entry = document.querySelector(link.getAttribute('href'));
    entry.querySelector('details').open = true;
    entry.focus();
  });
});
for (const button of document.querySelectorAll('.copy')) {
  button.onclick = async () => {
    const reference = button.previousElementSibling;
    try {
      await navigator.clipboard.writeText(reference.textContent.trim());
      button.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(reference);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Citation selected — copy';
    }
  };
}
