import { escapeHtml, safeHref, type Block, type Run } from './blocks';

function inlineHtml(runs: readonly Run[]): string {
  return runs
    .map((run) => {
      let html = escapeHtml(run.text);
      if (run.code) html = `<code>${html}</code>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      if (run.italic) html = `<em>${html}</em>`;
      if (run.strike) html = `<s>${html}</s>`;
      const href = safeHref(run.link);
      if (href) html = `<a href="${escapeHtml(href)}">${html}</a>`;
      return html;
    })
    .join('');
}

export function blocksToHtml(blocks: readonly Block[]): string {
  const parts: string[] = [];

  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        parts.push(`<h${block.level}>${inlineHtml(block.runs)}</h${block.level}>`);
        break;
      case 'paragraph':
        parts.push(`<p>${inlineHtml(block.runs)}</p>`);
        break;
      case 'quote':
        parts.push(`<blockquote><p>${inlineHtml(block.runs)}</p></blockquote>`);
        break;
      case 'list': {
        const tag = block.ordered ? 'ol' : 'ul';
        const items = block.items.map((item) => `  <li>${inlineHtml(item)}</li>`).join('\n');
        parts.push(`<${tag}>\n${items}\n</${tag}>`);
        break;
      }
      case 'code':
        parts.push(`<pre><code>${escapeHtml(block.text)}</code></pre>`);
        break;
      case 'table': {
        const rows = block.rows
          .map((row) => `    <tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
          .join('\n');
        parts.push(`<table>\n  <tbody>\n${rows}\n  </tbody>\n</table>`);
        break;
      }
      case 'rule':
        parts.push('<hr>');
        break;
    }
  }

  return parts.join('\n');
}

export function blocksToHtmlDocument(blocks: readonly Block[], title: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body>
${blocksToHtml(blocks)}
</body>
</html>
`;
}

function markdownText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/([*_`[\]])/g, '\\$1');
}

function markdownInline(runs: readonly Run[]): string {
  return runs
    .map((run) => {
      let text = run.code ? `\`${run.text.replace(/`/g, '\\`')}\`` : markdownText(run.text);
      if (run.bold) text = `**${text}**`;
      if (run.italic) text = `*${text}*`;
      if (run.strike) text = `~~${text}~~`;
      const href = safeHref(run.link);
      if (href) text = `[${text}](${href})`;
      return text;
    })
    .join('');
}

export function blocksToMarkdown(blocks: readonly Block[]): string {
  const parts: string[] = [];

  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        parts.push(`${'#'.repeat(block.level)} ${markdownInline(block.runs)}`);
        break;
      case 'paragraph':
        parts.push(markdownInline(block.runs));
        break;
      case 'quote':
        parts.push(`> ${markdownInline(block.runs)}`);
        break;
      case 'list':
        parts.push(
          block.items
            .map((item, index) => `${block.ordered ? `${index + 1}.` : '-'} ${markdownInline(item)}`)
            .join('\n'),
        );
        break;
      case 'code':
        parts.push(`\`\`\`${block.language ?? ''}\n${block.text.replace(/```/g, '``\\`')}\n\`\`\``);
        break;
      case 'table': {
        const rows = block.rows.map((row) => row.map((cell) => cell.replace(/\|/g, '\\|')));
        const width = Math.max(1, ...rows.map((row) => row.length));
        const line = (row: string[]) =>
          `| ${Array.from({ length: width }, (_, index) => row[index] ?? '').join(' | ')} |`;
        const [head, ...rest] = rows;
        parts.push(
          [line(head ?? []), line(Array.from({ length: width }, () => '---')), ...rest.map(line)].join('\n'),
        );
        break;
      }
      case 'rule':
        parts.push('---');
        break;
    }
  }

  return parts.length === 0 ? '' : `${parts.join('\n\n')}\n`;
}

/** Plain text keeps the reading order and prefixes lists; no markup survives. */
export function blocksToText(blocks: readonly Block[]): string {
  const parts: string[] = [];

  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
      case 'paragraph':
      case 'quote':
        parts.push(block.runs.map((run) => run.text).join(''));
        break;
      case 'list':
        parts.push(
          block.items
            .map((item, index) => `${block.ordered ? `${index + 1}.` : '-'} ${item.map((run) => run.text).join('')}`)
            .join('\n'),
        );
        break;
      case 'code':
        parts.push(block.text);
        break;
      case 'table':
        parts.push(block.rows.map((row) => row.join('\t')).join('\n'));
        break;
      case 'rule':
        parts.push('---');
        break;
    }
  }

  return parts.length === 0 ? '' : `${parts.join('\n\n')}\n`;
}
