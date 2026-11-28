/* Thank-you page: link to the customer's moon reading PDF for this order. */
(function () {
  var id = new URLSearchParams(location.search).get('session_id');
  var box = document.getElementById('reading-box');
  if (!box || !id || !/^cs_[A-Za-z0-9_]+$/.test(id)) return;
  var base = '/api/reading?session_id=' + encodeURIComponent(id);
  document.getElementById('reading-view').href = base;
  document.getElementById('reading-download').href = base + '&download=1';
  box.hidden = false;
})();
