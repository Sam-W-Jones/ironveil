import { describe, expect, it } from 'vitest';
import html from '../../index.html?raw';
import { GAME_NAME } from '../../src/menu/wording';

describe('the page before its scripts', () => {
  it('shows the title name in its own HTML', () => {
    const cover = /<section id="boot"[\s\S]*?<h1 class="menu-heading">([^<]*)<\/h1>/.exec(html);
    expect(cover?.[1]).toBe(GAME_NAME);
  });

  it('asks for every font the game uses, with the type and crossorigin that a font needs', () => {
    // Every font file the game ships.
    const used = Object.keys(import.meta.glob('../../src/assets/fonts/*.woff2')).map((path) =>
      path.replace('../../src/', ''),
    );
    expect(used).toHaveLength(2);
    for (const file of used) {
      const link = new RegExp(
        `<link\\s+rel="preload"\\s+href="/src/${file}"\\s+as="font"\\s+type="font/woff2"\\s+crossorigin\\s*/>`,
      );
      expect(html, file).toMatch(link);
    }
  });
});
