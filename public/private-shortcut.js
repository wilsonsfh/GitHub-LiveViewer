const search = document.getElementById('search');
search.addEventListener('input', () => {
  if (search.value.trim() === '/private' && document.documentElement.dataset.board !== 'private') window.location.assign('/private');
});
