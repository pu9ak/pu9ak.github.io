document.querySelectorAll('#venn a').forEach(link => {
  link.addEventListener('click', () => {
    const entry = document.querySelector(link.getAttribute('href'));
    entry.querySelector('details').open = true;
    entry.focus();
  });
});
