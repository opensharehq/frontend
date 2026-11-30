import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSocialApiBaseUrl, startSocialAuth } from './social-api';

describe('social API base URL', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('uses the normal API host for GitHub', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000/api/v1');
    vi.stubEnv('VITE_ATOMGIT_API_BASE_URL', 'http://127.0.0.1:8000/api/v1');

    expect(getSocialApiBaseUrl('github')).toBe('http://localhost:8000/api/v1');
  });

  it('allows AtomGit to use its IP-based host', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000/api/v1');
    vi.stubEnv('VITE_ATOMGIT_API_BASE_URL', 'http://127.0.0.1:8000/api/v1');

    expect(getSocialApiBaseUrl('atomgit')).toBe('http://127.0.0.1:8000/api/v1');
  });
});

describe('starting social authorization', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('submits login as a top-level POST and keeps binding credentials in the body', () => {
    vi.stubEnv('VITE_FRONTEND_SITE', 'cn');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8000/api/v1');
    vi.stubEnv('VITE_ATOMGIT_API_BASE_URL', 'http://127.0.0.1:8000/api/v1');
    const submissions: {
      method: string;
      action: string;
      target: string;
      rel: string | null;
      token: FormDataEntryValue | null;
    }[] = [];
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      expect(this.isConnected).toBe(true);
      submissions.push({
        method: this.method,
        action: this.action,
        target: this.target,
        rel: this.getAttribute('rel'),
        token: new FormData(this).get('access_token'),
      });
    });

    startSocialAuth('github');
    startSocialAuth('atomgit', 'binding-token');

    expect(submit).toHaveBeenCalledTimes(2);
    expect(submissions).toEqual([
      {
        method: 'post',
        action: 'http://localhost:8000/api/v1/auth/social/github/start?frontend_site=cn',
        target: '',
        rel: null,
        token: null,
      },
      {
        method: 'post',
        action: 'http://127.0.0.1:8000/api/v1/auth/social/atomgit/start?frontend_site=cn',
        target: '_blank',
        rel: 'noopener',
        token: 'binding-token',
      },
    ]);
    expect(document.querySelector('form')).toBeNull();
  });
});
