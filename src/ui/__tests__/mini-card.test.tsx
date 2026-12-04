import { create } from 'react-test-renderer';
import { expect, it } from 'vitest';
import { MiniCard } from '../MiniCard';

it('names hidden abilities on the overflow chip', () => {
  const view = create(<MiniCard def={{ name: 'Tansy', species: 'Mouse' }} artUrl={null} attack={1} hp={2} more={['Volley', 'Dawn-wake']} />);
  const chip = view.root.findByProps({ className: 'tok-more' });
  expect(chip.props.title).toBe('Also: Volley, Dawn-wake');
  expect(chip.props['aria-label']).toBe('Also: Volley, Dawn-wake');
  expect(chip.findByProps({ className: 'tok-more-full' }).children.join('')).toBe('+2 more');
});
