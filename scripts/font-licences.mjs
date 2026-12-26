import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/fonts/', import.meta.url);

/** The SIL OFL requires the licences to travel with the fonts: as files, and inside index.html for the single-file build. */
export function fontLicencesPlugin() {
  const licences = () => readdirSync(dir).filter(name => /^OFL-.+\.txt$/.test(name)).sort()
    .map(name => ({ name, text: readFileSync(new URL(name, dir), 'utf8') }));
  return {
    name: 'font-licences',
    generateBundle() {
      for (const { name, text } of licences()) this.emitFile({ type: 'asset', fileName: `licences/${name}`, source: text });
    },
    transformIndexHtml: () => [{
      tag: 'script',
      attrs: { type: 'text/plain', id: 'font-licences' },
      children: `\n${licences().map(({ name, text }) => `${name}\n\n${text}`).join('\n')}`,
      injectTo: 'head',
    }],
  };
}
