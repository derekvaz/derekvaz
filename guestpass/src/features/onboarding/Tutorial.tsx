import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui';
import { MicroCard } from '../../components/cards';
import { Icon } from '../../components/Icon';
import { seedEvents } from '../../data/seed';
import s from './onboarding.module.css';

const demo = seedEvents()[0];

const SLIDES = [
  {
    title: 'Find things to do nearby',
    body: 'Parties, markets, meetups and quiet nights out, a short walk or drive from you.',
    art: (
      <div className={s.slideArt} style={{ background: `url(${import.meta.env.BASE_URL}assets/oishi.png) center/cover` }} aria-hidden />
    ),
  },
  {
    title: 'Your pass is the ticket',
    body: 'Tap “Get a pass” and it lands in your Passes with a QR code for the door. Free events stay free.',
    art: (
      <div className={s.slideArt} style={{ background: 'var(--surface)' }} aria-hidden>
        <div style={{ pointerEvents: 'none' }}>
          <MicroCard event={demo} to="#" color="auburn" />
        </div>
      </div>
    ),
  },
  {
    title: 'Your data stays yours',
    body: 'No ads, no data brokers, no tracking pixels. We only use what you share to make Guestpass better for you, and you can download or delete it any time.',
    art: (
      <div className={s.slideArt} style={{ background: 'var(--primary-green-aa)' }} aria-hidden>
        <Icon name="lock" size={96} />
      </div>
    ),
  },
];

/** First-launch tutorial: static slides, skippable (PRD: Onboarding & authentication). */
export function Tutorial() {
  const [i, setI] = useState(0);
  const nav = useNavigate();
  const last = i === SLIDES.length - 1;
  const slide = SLIDES[i];
  const finish = () => {
    localStorage.setItem('guestpass.tutorialSeen', '1');
    nav('/signup');
  };
  return (
    <main className={s.tutorial}>
      <Button variant="ghost" className={s.skip} onClick={finish}>
        Skip
      </Button>
      <section className={`${s.slide} enter`} key={i} aria-roledescription="slide" aria-label={`${i + 1} of ${SLIDES.length}`}>
        {slide.art}
        <h1 className={s.slideTitle}>{slide.title}</h1>
        <p className={s.slideBody}>{slide.body}</p>
      </section>
      <div className={s.pager} aria-hidden>
        {SLIDES.map((_, n) => (
          <span key={n} className={`${s.pip} ${n === i ? s.pipActive : ''}`} />
        ))}
      </div>
      <Button block tall onClick={() => (last ? finish() : setI(i + 1))}>
        {last ? 'Create my account' : 'Next'}
      </Button>
      <p style={{ textAlign: 'center', margin: 'var(--space-4) 0 0' }}>
        <Link to="/signin" style={{ fontWeight: 600, textDecoration: 'none' }}>
          I already have an account
        </Link>
      </p>
    </main>
  );
}
