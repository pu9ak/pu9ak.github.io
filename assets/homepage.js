document.querySelectorAll('#venn a').forEach(link => {
  link.addEventListener('click', () => {
    document.querySelector(link.getAttribute('href')).focus();
  });
});
