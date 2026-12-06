const fs = require('node:fs');
const path = require('node:path');

const DISABLE_DIRECTIVE =
  /^\s*eslint-disable(?:-next-line|-line)?(?<rules>\s[^]*)?$/;

/** @type {import('eslint').Rule.RuleModule} */
const requireDisableDescription = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Every eslint-disable names the rules it turns off and says why after "--".',
    },
    schema: [],
    messages: {
      missingRules:
        'Name the rule this eslint-disable turns off. A blanket disable hides every future error in its range.',
      missingReason:
        'Say why the rule is wrong here: `// eslint-disable-next-line <rule> -- <reason>`. Fix the code instead when you cannot.',
    },
  },
  create: context => ({
    Program: () => {
      for (const comment of context.sourceCode.getAllComments()) {
        const match = DISABLE_DIRECTIVE.exec(comment.value);

        if (!match) {
          continue;
        }

        const [rules, reason] = (match.groups.rules ?? '').split(/\s--\s/);

        if (!rules.trim()) {
          context.report({ loc: comment.loc, messageId: 'missingRules' });
        } else if (!reason?.trim()) {
          context.report({ loc: comment.loc, messageId: 'missingReason' });
        }
      }
    },
  }),
};

const ROUTE_FILES = new Set([
  'index',
  '_layout',
  'page',
  'layout',
  'template',
  'loading',
  'default',
]);

const isComponentFolder = segment => /^[A-Z]/.test(segment);

const toPosix = filePath => filePath.split(path.sep).join('/');

const stripGroup = segment => segment.replace(/^\((.+)\)$/, '$1');

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts'];

// A lowercase segment is either a child route folder or a file of the screen
// itself (`./useAgentsController`, `./constants`, `./index`). Only the disk
// tells them apart, so a file is dropped before comparing route segments.
const isSourceFile = absolutePath =>
  SOURCE_EXTENSIONS.some(extension =>
    fs.existsSync(`${absolutePath}${extension}`),
  ) ||
  (SOURCE_EXTENSIONS.includes(path.extname(absolutePath)) &&
    fs.existsSync(absolutePath));

const routeMirror = (relativeToApp, extension) => {
  const segments = relativeToApp.split('/').map(stripGroup);
  const fileName = path.basename(segments.pop(), extension);

  if (!ROUTE_FILES.has(fileName)) {
    segments.push(fileName);
  }

  return segments;
};

const screenMirror = relativeToScreens => {
  const segments = relativeToScreens.split('/');
  segments.pop();
  const firstComponent = segments.findIndex(isComponentFolder);

  return firstComponent === -1 ? segments : segments.slice(0, firstComponent);
};

const isAllowedScreenImport = (mirror, target) => {
  for (let { length } = mirror; length >= 1; length -= 1) {
    const prefix = mirror.slice(0, length);
    const samePrefix = prefix.every(
      (segment, index) => target[index] === segment,
    );

    if (!samePrefix) {
      continue;
    }

    const rest = target.slice(length);

    if (rest.length === 0 || isComponentFolder(rest[0])) {
      return true;
    }
  }

  return false;
};

/** @type {import('eslint').Rule.RuleModule} */
const screenBoundaries = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'A route and its screen components only import screen components from their own route or an ancestor route.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          appDir: { type: 'string' },
          screensDir: { type: 'string' },
          alias: { type: 'string' },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      crossScreen:
        '"{{target}}" belongs to another screen. Generic UI moves to components/ui; a domain component shared by sibling routes moves to their common ancestor folder (see "Components" in AGENTS.md).',
    },
  },
  create: context => {
    const {
      appDir = 'src/app',
      screensDir = 'src/components/screens',
      alias = '@/components/screens',
    } = context.options[0] ?? {};
    const root = context.cwd;
    const fileName = toPosix(path.relative(root, context.filename));
    const extension = path.extname(fileName);

    let mirror;

    if (fileName.startsWith(`${appDir}/`)) {
      mirror = routeMirror(fileName.slice(appDir.length + 1), extension);
    } else if (fileName.startsWith(`${screensDir}/`)) {
      mirror = screenMirror(fileName.slice(screensDir.length + 1));
    } else {
      return {};
    }

    const resolveTarget = source => {
      if (source === alias || source.startsWith(`${alias}/`)) {
        return source.slice(alias.length + 1);
      }

      if (source.startsWith('.')) {
        const absolute = toPosix(
          path.relative(
            root,
            path.resolve(path.dirname(context.filename), source),
          ),
        );

        if (absolute.startsWith(`${screensDir}/`)) {
          return absolute.slice(screensDir.length + 1);
        }
      }

      return null;
    };

    const check = node => {
      if (!node.source || typeof node.source.value !== 'string') {
        return;
      }

      const target = resolveTarget(node.source.value);

      if (target === null) {
        return;
      }

      const segments = target.split('/').filter(Boolean);

      if (
        segments.length > 0 &&
        isSourceFile(path.join(root, screensDir, ...segments))
      ) {
        segments.pop();
      }

      if (!isAllowedScreenImport(mirror, segments)) {
        context.report({
          node: node.source,
          messageId: 'crossScreen',
          data: { target: node.source.value },
        });
      }
    };

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
};

/** @type {import('eslint').ESLint.Plugin} */
module.exports = {
  meta: { name: 'local' },
  rules: {
    'require-disable-description': requireDisableDescription,
    'screen-boundaries': screenBoundaries,
  },
};
