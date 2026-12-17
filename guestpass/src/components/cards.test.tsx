import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LargeCard, MicroCard } from './cards';
import { seedEvents } from '../data/seed';

const e = { ...seedEvents(new Date(2026, 3, 18, 9))[0], badge: 'limited' as const };

describe('cards', () => {
  it('renders the Figma card anatomy with an accessible name', () => {
    render(<MemoryRouter><LargeCard event={e} /></MemoryRouter>);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', `/e/${e.id}`);
    expect(link).toHaveAccessibleName(/^Limited offer April 18 Oishi @ 915 Dupont/);
    expect(screen.getByText('@ 915 Dupont')).toBeInTheDocument();
    expect(screen.getByText('Limited offer')).toBeInTheDocument();
    expect(screen.getByText('Apr')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
  });

  it('marks canceled events in text, not just colour', () => {
    render(<MemoryRouter><MicroCard event={{ ...e, status: 'canceled' }} /></MemoryRouter>);
    expect(screen.getByText('Canceled')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAccessibleName(/Event is canceled/);
  });
});
