// Cookie Consent Banner — lightweight, DSGVO-compliant
(function() {
  if (!localStorage.getItem('cookie_consent')) {
    document.getElementById('cookieBanner').style.display = 'flex';
  }
})();

function acceptCookies() {
  localStorage.setItem('cookie_consent', 'accepted');
  document.getElementById('cookieBanner').style.display = 'none';
}
