
'use client';

import { FormEvent, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/Header';
import './login.css';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setBusy(true);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: username.trim(),
          password,
          redirect: params.get('redirect') || '/',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Username atau password tidak valid.');
      }

      router.replace(data.redirect || '/');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengakses server.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-container">
        <section className="login-box">

          {/* HEADING DAN LOGO */}
          <div className="login-heading">

            <div className="login-brand">
              <img
                src="https://lintas-dataset.ruli-andaru.workers.dev/assets/jogja.png"
                alt="Logo Pemerintah Kota Yogyakarta"
                className="login-logo-jogja"
              />

              <img
                src="https://lintas-dataset.ruli-andaru.workers.dev/assets/logo.png"
                alt="Logo DPUPKP"
                className="login-logo-dpupkp"
              />
            </div>

            <h1>Selamat Datang</h1>

            <p>
              Silakan masuk untuk mengakses
              Layanan Informasi Jembatan Kota Yogyakarta
            </p>

          </div>

          {/* PESAN ERROR */}
          {error && (
            <div className="login-error" role="alert">
              <span className="error-icon">!</span>
              <span>{error}</span>
            </div>
          )}

          {/* FORM LOGIN */}
          <form onSubmit={submit} className="login-form">

            <div className="login-field">
              <label htmlFor="username">
                Username
              </label>

              <div className="input-wrapper">
                <input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  autoComplete="username"
                  required
                  disabled={busy}
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="password">
                Password
              </label>

              <div className="password-wrapper">
                <input
                  id="password"
                  type={show ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  autoComplete="current-password"
                  required
                  disabled={busy}
                />

                <button
                  type="button"
                  onClick={() => setShow((current) => !current)}
                  aria-label={
                    show
                      ? 'Sembunyikan password'
                      : 'Tampilkan password'
                  }
                  disabled={busy}
                >
                  <i
                    className={`bi ${
                      show ? 'bi-eye' : 'bi-eye-slash'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {/* TOMBOL MASUK */}
            <button
              type="submit"
              className="login-button"
              disabled={busy}
            >
              <span>
                {busy ? 'MEMERIKSA...' : 'MASUK'}
              </span>

              {!busy && (
                <span className="button-arrow">→</span>
              )}
            </button>

          </form>

          {/* FOOTER */}
          <div className="login-footer">
            <span className="footer-line" />

            <p>
              Layanan Informasi Jembatan Kota Yogyakarta
            </p>
          </div>

        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <>
      <Header />

      <Suspense
        fallback={
          <main className="login-page">
            <div className="login-container">
              <div className="login-box">
                Memuat halaman login...
              </div>
            </div>
          </main>
        }
      >
        <LoginForm />
      </Suspense>
    </>
  );
}
