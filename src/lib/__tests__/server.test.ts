import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { withParam } from '../server';

describe('withParam', () => {
  it('puts the message before the #section, where the page can read it', () => {
    expect(withParam('/app/reservas/1#chat', 'ok', 'Listo')).toBe('/app/reservas/1?ok=Listo&en=chat#chat');
  });
  it('replaces the previous message', () => {
    expect(withParam('/app/casos?ok=x&en=chat&tab=a', 'error', 'No')).toBe('/app/casos?tab=a&error=No');
  });
});
