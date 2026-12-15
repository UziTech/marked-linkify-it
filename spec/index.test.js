import { Marked } from 'marked';
import markedLinkifyIt from '../src/index.js';

describe('linkify-it', () => {
  test('no options', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('example.com')).toEqual(expect.stringMatching('href="http://example.com"'));
  });

  test('add schemas', () => {
    const marked = new Marked(markedLinkifyIt({
      schemas: {
        'test:': {
          validate: (text, pos, self) => {
            return text.startsWith('test:') ? text.length : 0;
          },
          normalize: (match, self) => {
            return self.normalize(match);
          },
        },
      },
    }));
    expect(marked.parse('test://example.com')).toBe('<p><a href="test://example.com">test://example.com</a></p>\n');
  });

  test('add options', () => {
    const marked = new Marked(markedLinkifyIt({ fuzzyLink: false }));
    expect(marked.parse('example.com')).toBe('<p>example.com</p>\n');
  });

  test('only domain', () => {
    const marked = new Marked(markedLinkifyIt({ tlds: 'onion' }));
    expect(marked.parse('example.com')).toBe('<p>example.com</p>\n');
    expect(marked.parse('example.onion')).toEqual(expect.stringMatching('href="http://example.onion"'));
  });

  test('add domain', () => {
    const marked = new Marked(markedLinkifyIt({ tlds: 'onion', tldsKeepOld: true }));
    expect(marked.parse('example.com')).toEqual(expect.stringMatching('href="http://example.com"'));
    expect(marked.parse('example.onion')).toEqual(expect.stringMatching('href="http://example.onion"'));
  });

  test('brackets', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('<example.com>')).toBe('<p><a href="http://example.com">example.com</a></p>\n');
  });

  test('not first token', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('at example.com')).toBe('<p>at <a href="http://example.com">example.com</a></p>\n');
  });

  test('not first token with brackets', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('at <example.com>')).toBe('<p>at <a href="http://example.com">example.com</a></p>\n');
  });

  test('integration with other tokens', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('# **example.com**')).toBe('<h1><strong><a href="http://example.com">example.com</a></strong></h1>\n');
  });

  test('not convert link text', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('[https://example1.com](https://example2.com)')).toBe('<p><a href="https://example2.com">https://example1.com</a></p>\n');
  });

  test('not convert image text', () => {
    const tokenTypes = [];
    const marked = new Marked(markedLinkifyIt(), {
      walkTokens(token) {
        tokenTypes.push(token.type);
      },
    });
    expect(marked.parse('![example1.com](https://example2.com)')).toBe('<p><img src="https://example2.com" alt="example1.com"></p>\n');
    expect(tokenTypes).not.toContain('link');
  });

  test('not convert html link text', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('<a href="https://example2.com">example1.com</a> example3.com')).toBe('<p><a href="https://example2.com">example1.com</a> <a href="http://example3.com">example3.com</a></p>\n');
  });

  test('not convert html block', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('<div>example.com</div>')).toBe('<div>example.com</div>');
  });

  test('keep text in inline html as is', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('<code>a&b example.com</code>')).toBe('<p><code>a&b <a href="http://example.com">example.com</a></code></p>\n');
  });

  test('multiple links', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('a example.com b example.org c')).toBe('<p>a <a href="http://example.com">example.com</a> b <a href="http://example.org">example.org</a> c</p>\n');
  });

  test('not convert email in code span', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('`foo@example.com`')).toBe('<p><code>foo@example.com</code></p>\n');
    expect(marked.parse('annotate with `@Annotation.name=value`')).toBe('<p>annotate with <code>@Annotation.name=value</code></p>\n');
  });

  test('email in emphasis and strikethrough', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('*foo@example.com*')).toBe('<p><em><a href="mailto:foo@example.com">foo@example.com</a></em></p>\n');
    expect(marked.parse('**foo@example.com**')).toBe('<p><strong><a href="mailto:foo@example.com">foo@example.com</a></strong></p>\n');
    expect(marked.parse('~~foo@example.com~~')).toBe('<p><del><a href="mailto:foo@example.com">foo@example.com</a></del></p>\n');
  });

  test('list and table', () => {
    const marked = new Marked(markedLinkifyIt());
    expect(marked.parse('- example.com')).toBe('<ul>\n<li><a href="http://example.com">example.com</a></li>\n</ul>\n');
    expect(marked.parse('| example.com |\n| - |\n| example.org |')).toBe('<table>\n<thead>\n<tr>\n<th><a href="http://example.com">example.com</a></th>\n</tr>\n</thead>\n<tbody><tr>\n<td><a href="http://example.org">example.org</a></td>\n</tr>\n</tbody></table>\n');
  });

  test('child tokens of other extensions', () => {
    const marked = new Marked(markedLinkifyIt(), {
      extensions: [{
        name: 'note',
        level: 'block',
        tokenizer(src) {
          const match = /^!(.*)(?:\n|$)/.exec(src);
          if (match) {
            return {
              type: 'note',
              raw: match[0],
              lines: [[this.lexer.inlineTokens(match[1])]],
            };
          }
        },
        renderer(token) {
          return `<aside>${this.parser.parseInline(token.lines.flat(Infinity))}</aside>\n`;
        },
        childTokens: ['title', 'lines'],
      }],
    });
    expect(marked.parse('!note example.com\n\nexample.org')).toBe('<aside>note <a href="http://example.com">example.com</a></aside>\n<p><a href="http://example.org">example.org</a></p>\n');
  });
});
