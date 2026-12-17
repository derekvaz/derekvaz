import { Link } from 'react-router-dom';
import { LogoMark } from '../../components/Logo';
import { ButtonLink } from '../../components/ui';
import s from './onboarding.module.css';

/** Figma "Splash" (283:24). */
export function Splash() {
  return (
    <main className={s.splash}>
      <img className={s.bg} src={`${import.meta.env.BASE_URL}assets/splash.png`} alt="" aria-hidden />
      <div className={s.brand}>
        <LogoMark />
        <h1 className={s.brandName}>guestpass</h1>
      </div>
      <p className={s.tagline}>Events made simple. Get out. Get in.</p>
      <div className={s.actions}>
        <ButtonLink to="/welcome" block tall>
          Get started
        </ButtonLink>
        <Link to="/signin" className={s.signin}>
          Sign in
        </Link>
      </div>
    </main>
  );
}
