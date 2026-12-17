import { seedEvents } from '../../data/seed';
import { Badge, DateBadge, EventRow, LargeCard, MicroCard, SmallCard } from '../../components/cards';
import { Button, Chips, EmptyState, Rail, Section } from '../../components/ui';

/** Component gallery for design review against Figma (Components section 377:388). */
export function DevComponents() {
  const [a, b, c] = seedEvents();
  const canceled = { ...b, status: 'canceled' as const };
  return (
    <main className="page" style={{ paddingBottom: 40 }}>
      <h1 className="h1" style={{ marginBottom: 24 }}>
        Components
      </h1>
      <div className="stack" style={{ gap: 32 }}>
        <Section title="Badges">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Badge variant="limited" />
            <Badge variant="invite" />
            <Badge variant="canceled" />
            <DateBadge iso={a.startsAt} />
          </div>
        </Section>
        <Section title="Large card (334:204)">
          <LargeCard event={{ ...a, badge: 'limited' }} to="#" />
        </Section>
        <Section title="Small card (334:203)">
          <Rail label="Small cards">
            <SmallCard event={{ ...a, badge: 'limited' }} to="#" />
            <SmallCard event={canceled} to="#" />
          </Rail>
        </Section>
        <Section title="Micro card (334:202)">
          <Rail label="Micro cards">
            <MicroCard event={{ ...a, badge: 'limited' }} to="#" color="auburn" />
            <MicroCard event={{ ...c, badge: 'limited' }} to="#" color="blue" />
            <MicroCard event={a} to="#" color="green" />
          </Rail>
        </Section>
        <Section title="Event row">
          <EventRow event={a} to="#" aside="1.2 mi away" />
          <EventRow event={canceled} to="#" />
        </Section>
        <Section title="Chips and buttons">
          <Chips label="Demo" options={[{ value: 'a', label: 'Today' }, { value: 'b', label: 'Tomorrow' }]} value="a" onChange={() => {}} />
          <Button block tall>
            Get started
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Danger</Button>
        </Section>
        <Section title="Empty state">
          <EmptyState icon="search" title="No results for “zzz”" body="Try a broader word." />
        </Section>
      </div>
    </main>
  );
}
