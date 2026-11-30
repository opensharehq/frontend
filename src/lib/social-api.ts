import { getFrontendSite } from './frontend-site';

const DEFAULT_API_BASE_URL = 'http://localhost:8000/api/v1';

export function getSocialApiBaseUrl(provider: string): string {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL;
  if (provider !== 'atomgit') return apiBaseUrl;

  return import.meta.env.VITE_ATOMGIT_API_BASE_URL || apiBaseUrl;
}

export function startSocialAuth(provider: string, accessToken?: string) {
  const baseUrl = getSocialApiBaseUrl(provider).replace(/\/$/, '');
  const action = new URL(
    `${baseUrl}/auth/social/${encodeURIComponent(provider)}/start`,
    window.location.origin,
  );
  action.searchParams.set('frontend_site', getFrontendSite());

  // Use browser navigation so the backend can set its OAuth session cookie
  // and redirect to the provider across origins.
  const form = document.createElement('form');
  form.method = 'post';
  form.action = action.href;
  form.hidden = true;
  if (accessToken) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = 'access_token';
    input.value = accessToken;
    form.append(input);
    form.target = '_blank';
    form.setAttribute('rel', 'noopener');
  }

  document.body.append(form);
  try {
    form.submit();
  } finally {
    form.remove();
  }
}
