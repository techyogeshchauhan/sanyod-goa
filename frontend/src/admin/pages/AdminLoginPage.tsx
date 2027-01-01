import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { adminLoginSchema, type AdminLoginInput } from '@shared/schemas/auth';
import { FieldError } from '@/components/common/FieldError';
import { PasswordInput } from '@/components/common/PasswordInput';
import { SunriseLotus } from '@/components/ui/SunriseLotus';
import { applyApiError } from '@/utils/forms';
import { optimizedSrc } from '@/utils/images';
import { AdminBrand, AdminChrome } from '../AdminLayout';
import { useAdminAuth } from '../AdminAuth';

/** Admin sign-in (admin/login.php): username, password, Remember Me. */
export default function AdminLoginPage() {
  const { admin, login } = useAdminAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setErrorText] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginInput>({ resolver: zodResolver(adminLoginSchema), defaultValues: { remember: false } });

  const from = (location.state as { from?: { pathname: string } } | null)?.from?.pathname ?? '/admin';
  const target = from.startsWith('/admin') && from !== '/admin/login' ? from : '/admin';
  if (admin) return <Navigate to={target} replace />;

  const onSubmit = handleSubmit(async (values) => {
    setErrorText(null);
    try {
      await login(values);
      navigate(target, { replace: true });
    } catch (err) {
      setErrorText(applyApiError(err, setError));
    }
  });

  return (
    <>
      <AdminChrome />
      <div className="admin-login">
        <aside className="admin-login-panel">
          <a href="/" className="admin-brand" title="Back to the website">
            <AdminBrand />
          </a>
          <div className="sunrise">
            <div className="sunrise-disc" aria-hidden="true" />
            <SunriseLotus />
            <img
              src={optimizedSrc('/images/SanYod.jpg')}
              alt="A meditating sage beneath the Hindi title Sankhya Yoga Darshan"
              width={853}
              height={1280}
            />
          </div>
        </aside>

        <main className="admin-login-form">
          <form onSubmit={onSubmit} noValidate>
            <h1>Admin login</h1>
            <p className="form-lead">For SANYOD staff.</p>

            {error && (
              <div className="alert alert-danger" role="alert">
                {error}
              </div>
            )}

            <div className="mb-3">
              <label className="form-label" htmlFor="username">
                Username
              </label>
              <input
                id="username"
                type="text"
                className={`form-control${errors.username ? ' is-invalid' : ''}`}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                {...register('username')}
              />
              <FieldError message={errors.username?.message} />
            </div>

            <div className="mb-3">
              <label className="form-label" htmlFor="password">
                Password
              </label>
              <PasswordInput
                id="password"
                className={`form-control${errors.password ? ' is-invalid' : ''}`}
                autoComplete="current-password"
                {...register('password')}
              />
              <FieldError message={errors.password?.message} />
            </div>

            <div className="form-check mb-4">
              <input id="remember" type="checkbox" className="form-check-input" {...register('remember')} />
              <label className="form-check-label" htmlFor="remember">
                Remember me for 30 days
              </label>
            </div>

            <button type="submit" className="btn btn-admin w-100" disabled={isSubmitting}>
              {isSubmitting && <span className="spinner-border spinner-border-sm" aria-hidden="true"></span>}
              {isSubmitting ? 'Logging in…' : 'Login'}
            </button>

            <div className="form-help">
              <p>Forgot your password? A super admin can set a new one under Admin Accounts.</p>
              <a href="/">Back to the website</a>
            </div>
          </form>
        </main>
      </div>
    </>
  );
}
