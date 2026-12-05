import { state, PAGE_TITLES } from './state.js';
import { api, escapeHtml, icon, setBusy } from './core.js';

const app = document.querySelector('#app');
let authReturnPage = '';

export function renderAuth(errorMessage = '', returnPage = '') {
  const validReturnPage = Object.hasOwn(PAGE_TITLES, returnPage) && returnPage !== 'login' ? returnPage : '';
  if (validReturnPage) authReturnPage = validReturnPage;
  else if (!errorMessage) authReturnPage = '';
  try {
    if (authReturnPage) sessionStorage.setItem('herox_return_to', authReturnPage);
    else sessionStorage.removeItem('herox_return_to');
  } catch {
    // The sign-in flow still works when session storage is unavailable.
  }
  const isRegister = state.authMode === 'register';
  app.innerHTML = `
    <div class="auth-layout">
      <section class="auth-intro">
        <a class="brand" href="/" data-route="docs"><span class="brand-mark">H</span><span>herox<small>Community, sorted.</small></span></a>
        <div class="auth-hero">
          <span class="eyebrow">Your server. Your space.</span>
          <h1>Make community management feel <em>effortless.</em></h1>
          <p>Configure moderation, verification, and community tools from one calm control center.</p>
          <div class="auth-features">
            <span>${icon('shield', 17)} Permission-checked server access</span>
            <span>${icon('settings', 17)} Verification, moderation, and commands</span>
            <span>${icon('palette', 17)} Nine curated dashboard palettes</span>
          </div>
          <div class="auth-resource-links"><a href="/docs" data-route="docs">Documentation</a><a href="/faq" data-route="faq">FAQ</a><a href="/changelog" data-route="changelog">What’s new</a></div>
        </div>
        <div class="auth-art"><img src="/assets/herox/run.jpg" alt="Herox reaction artwork"><div class="art-note"><span class="status-dot"></span> Ready when your community is.</div></div>
      </section>
      <section class="auth-panel-wrap">
        <div class="auth-panel">
          <span class="eyebrow">${isRegister ? 'Create an account' : 'Welcome back'}</span>
          <h2>${isRegister ? 'Connect your Discord' : 'Sign in to Herox'}</h2>
          <p>${isRegister ? 'Create an email and password, then verify both through Discord.' : 'Use Discord or your linked email to access servers you administer.'}</p>
          <div class="auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" class="${isRegister ? '' : 'active'}" data-auth-mode="login" role="tab" aria-selected="${!isRegister}">Sign in</button>
            <button type="button" class="${isRegister ? 'active' : ''}" data-auth-mode="register" role="tab" aria-selected="${isRegister}">Register</button>
          </div>
          ${isRegister ? `
            <form id="email-register" novalidate>
              <div class="field"><label for="register-email">Email address</label><input id="register-email" name="email" type="email" autocomplete="email" maxlength="254" required></div>
              <div class="field"><label for="register-password">Password</label><input id="register-password" name="password" type="password" autocomplete="new-password" minlength="12" maxlength="200" required><small>Use at least 12 characters.</small></div>
              <div class="field"><label for="register-confirm">Confirm password</label><input id="register-confirm" name="confirmPassword" type="password" autocomplete="new-password" minlength="12" maxlength="200" required></div>
              <button class="primary-button full-width" type="submit">${icon('arrow', 17)} Continue with Discord</button>
              <p class="error-text" role="alert">${escapeHtml(errorMessage)}</p>
            </form>
            <p class="auth-note">Use the verified email on your Discord account. Future email sign-ins also require a code sent to your Discord DMs.</p>
          ` : `
            <a class="discord-button button-link" href="/auth/discord" data-oauth="${escapeHtml(authReturnPage)}">${icon('bot', 18)} Continue with Discord</a>
            <div class="divider">or use email</div>
            <form id="email-login" novalidate>
              <div class="field"><label for="login-email">Email address</label><input id="login-email" name="email" type="email" autocomplete="email" maxlength="254" required></div>
              <div class="field"><label for="login-password">Password</label><input id="login-password" name="password" type="password" autocomplete="current-password" maxlength="200" required></div>
              <button class="primary-button full-width" type="submit">Continue with email</button>
              <p class="error-text" role="alert">${escapeHtml(errorMessage)}</p>
            </form>
            <p class="auth-note">Email sign-in requires a one-time code sent to your linked Discord account.</p>
          `}
        </div>
        <p class="auth-security">${icon('lock', 14)} No IP addresses are collected or stored.</p>
      </section>
    </div>`;
  app.querySelectorAll('[data-auth-mode]').forEach(button => button.addEventListener('click', () => {
    state.authMode = button.dataset.authMode;
    renderAuth('', returnPage);
  }));
  app.querySelector('#email-login')?.addEventListener('submit', beginEmailLogin);
  app.querySelector('#email-register')?.addEventListener('submit', beginRegistration);
  app.querySelector('[data-oauth]')?.addEventListener('click', event => {
    try {
      if (event.currentTarget.dataset.oauth) sessionStorage.setItem('herox_return_to', event.currentTarget.dataset.oauth);
    } catch {
      // The OAuth flow still works when session storage is unavailable.
    }
  });
}

async function beginRegistration(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = form.elements.email.value.trim().toLowerCase();
  const password = form.elements.password.value;
  const confirmPassword = form.elements.confirmPassword.value;
  const error = form.querySelector('.error-text');
  const button = form.querySelector('button[type="submit"]');
  if (password !== confirmPassword) {
    error.textContent = 'Passwords do not match.';
    return;
  }
  setBusy(button, true, 'Preparing Discord sign-in…');
  error.textContent = '';
  try {
    const result = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) });
    location.assign(result.authorizationUrl);
  } catch (requestError) {
    error.textContent = requestError.message;
    setBusy(button, false);
  }
}

async function beginEmailLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const email = form.elements.email.value.trim().toLowerCase();
  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true, 'Sending verification code…');
  try {
    await api('/api/auth/email/login', {
      method: 'POST',
      body: JSON.stringify({ email, password: form.elements.password.value }),
    });
    renderOtp(email);
  } catch (error) {
    form.querySelector('.error-text').textContent = error.message;
    setBusy(button, false);
  }
}

function renderOtp(email) {
  app.innerHTML = `
    <div class="auth-layout auth-layout-compact">
      <section class="auth-intro">
        <a class="brand" href="/" data-route="docs"><span class="brand-mark">H</span><span>herox<small>Community, sorted.</small></span></a>
        <div class="auth-hero"><span class="eyebrow">Identity check</span><h1>One quick <em>verification.</em></h1><p>We sent a six-digit sign-in code to the Discord account linked to this email. It expires in five minutes.</p></div>
        <div class="auth-art"><img src="/assets/herox/sleep.jpg" alt="Herox reaction artwork"></div>
      </section>
      <section class="auth-panel-wrap"><div class="auth-panel">
        <span class="eyebrow">Check your Discord DMs</span><h2>Enter your code</h2>
        <p>Signing in as <strong>${escapeHtml(email)}</strong></p>
        <form id="otp-login">
          <input type="hidden" name="email" value="${escapeHtml(email)}">
          <div class="field"><label for="otp-code">Six-digit code</label><input id="otp-code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required autofocus></div>
          <button class="primary-button full-width" type="submit">Verify and sign in</button>
          <p class="error-text" role="alert"></p>
        </form>
        <button class="secondary-button full-width" id="back-login" type="button">Back to sign in</button>
        <p class="auth-note">Your code is private. Herox staff will never ask you to share it.</p>
      </div></section>
    </div>`;
  app.querySelector('#otp-login').addEventListener('submit', verifyOtp);
  app.querySelector('#back-login').addEventListener('click', () => renderAuth('', authReturnPage));
}

async function verifyOtp(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"]');
  setBusy(button, true, 'Verifying…');
  try {
    const result = await api('/api/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ email: form.elements.email.value, code: form.elements.code.value }),
    });
    state.csrf = result.csrfToken;
    window.dispatchEvent(new CustomEvent('dashboard:signed-in'));
  } catch (error) {
    form.querySelector('.error-text').textContent = error.message;
    setBusy(button, false);
  }
}
