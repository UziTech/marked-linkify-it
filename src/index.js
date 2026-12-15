import { LinkifyIt } from 'linkify-it';

const defaultOptions = {
  fuzzyLink: true,
};

export default function markedLinkifyIt(options = {}) {
  const {
    tlds,
    tldsKeepOld,
    schemas,
    ...linkifyItOptions
  } = options;
  const linkify = new LinkifyIt({ ...defaultOptions, ...linkifyItOptions });
  addTlds(linkify, tlds, tldsKeepOld);
  addSchemas(linkify, schemas);

  return {
    hooks: {
      // Linkify the text tokens after marked has parsed the markdown, like
      // markdown-it does. A link found in the source could swallow markdown
      // syntax, because email addresses may contain ` * and ~.
      processAllTokens(tokens) {
        const childTokens = this.options.extensions?.childTokens;
        linkifyTokens(tokens, linkify, childTokens, { inLink: false });
        return tokens;
      },
    },
  };
}

// Walks the tokens in the same way as marked's walkTokens.
function linkifyTokens(tokens, linkify, childTokens, state) {
  for (const token of tokens) {
    switch (token.type) {
      case 'link':
      case 'image': {
        // Do not create links in link text.
        break;
      }
      case 'html': {
        // Only inline html tokens track whether they are inside an <a> tag.
        if ('inLink' in token) {
          state.inLink = token.inLink;
        }
        break;
      }
      case 'table': {
        for (const cell of token.header) {
          linkifyTokens(cell.tokens, linkify, childTokens, state);
        }
        for (const row of token.rows) {
          for (const cell of row) {
            linkifyTokens(cell.tokens, linkify, childTokens, state);
          }
        }
        break;
      }
      case 'list': {
        linkifyTokens(token.items, linkify, childTokens, state);
        break;
      }
      default: {
        if (childTokens?.[token.type]) {
          for (const childTokensName of childTokens[token.type]) {
            if (token[childTokensName]) {
              linkifyTokens(token[childTokensName].flat(Infinity), linkify, childTokens, state);
            }
          }
        } else if (token.tokens) {
          linkifyTokens(token.tokens, linkify, childTokens, state);
        } else if (token.type === 'text' && !state.inLink) {
          linkifyText(token, linkify);
        }
      }
    }
  }
}

// Splits the text of the token into text and link child tokens.
// marked renders the child tokens of a text token instead of its text.
function linkifyText(token, linkify) {
  const text = token.text;
  const matches = linkify.match(text);

  if (!matches) {
    return;
  }

  const tokens = [];
  let lastIndex = 0;
  for (const match of matches) {
    let start = match.index;
    let end = match.lastIndex;
    if (text.charAt(start - 1) === '<' && text.charAt(end) === '>') {
      // Remove the angle brackets around a link like <example.com>.
      start--;
      end++;
    }

    if (start > lastIndex) {
      tokens.push(createTextToken(text.slice(lastIndex, start), token.escaped));
    }
    tokens.push({
      type: 'link',
      raw: text.slice(start, end),
      href: match.url,
      title: null,
      text: match.text,
      tokens: [createTextToken(match.text, token.escaped)],
    });
    lastIndex = end;
  }

  if (lastIndex < text.length) {
    tokens.push(createTextToken(text.slice(lastIndex), token.escaped));
  }

  token.tokens = tokens;
}

// Keeping the escaped flag leaves text inside raw html like <code> as it is.
function createTextToken(text, escaped) {
  return {
    type: 'text',
    raw: text,
    text,
    escaped,
  };
}

function addTlds(linkify, tlds, tldsKeepOld) {
  if (tlds) {
    linkify.tlds(tlds, tldsKeepOld);
  }
}

function addSchemas(linkify, schemas) {
  if (schemas) {
    for (const [schema, config] of Object.entries(schemas)) {
      linkify.add(schema, config);
    }
  }
}
