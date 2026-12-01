import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import postcss from 'postcss';
import parseValue from 'postcss-value-parser';
import ts from 'typescript';

const palettePath = join('src', 'ui', 'tokens.css');
const simulatorPaths = new Set([join('src', 'preview'), join('app', '%5F%5Fzoom-preview')]);
const tokenNames = new Set<string>();
postcss.parse(readFileSync(palettePath, 'utf8'), { from: palettePath }).walkDecls(/^--/, (decl) => {
  tokenNames.add(decl.prop);
});

const colorNames = new Set(Object.keys(createRequire(__filename)('color-name')));
const colorFunctions = new Set([
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch',
  'color', 'device-cmyk', 'light-dark', 'color-contrast', 'contrast-color',
]);
const colorProperty = /^(--|.*(?:color|background|shadow|border|outline|decoration|emphasis)|fill|stroke|filter|mask|caret)/i;
const failures: string[] = [];

function checkColors(value: string, allowNamedCheck: boolean, report: (message: string) => void) {
  parseValue(value).walk((node) => {
    if (node.type === 'function') {
      const name = node.value.toLowerCase();
      if (name === 'url') return false;
      if (colorFunctions.has(name)) {
        report(`raw color function ${name}(`);
        return false;
      }
    }
    if (node.type === 'word' && (/^#[\da-f]{3,8}$/i.test(node.value)
      || (allowNamedCheck && colorNames.has(node.value.toLowerCase())))) {
      report(`raw color ${node.value}`);
    }
  });
}

function checkCss(path: string, source: string) {
  const css = postcss.parse(source, { from: path });
  css.walkDecls((decl) => {
    const line = decl.source?.start?.line ?? 1;
    const report = (message: string) => failures.push(`${path}:${line}: ${message}`);
    if (tokenNames.has(decl.prop)) report(`override of ${decl.prop}`);
    checkColors(decl.value, colorProperty.test(decl.prop), report);
  });
  css.walkAtRules('property', (rule) => {
    if (tokenNames.has(rule.params.trim())) {
      failures.push(`${path}:${rule.source?.start?.line ?? 1}: @property override of ${rule.params}`);
    }
  });
}

function checkJsx(path: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  function visit(node: ts.Node) {
    const report = (message: string) => failures.push(
      `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: ${message}`,
    );
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText(file) === 'style') {
      report('inline <style> element');
    }
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText(file);
      if (name === 'style') report('inline style prop; use a tokenized CSS class');
      if (/^(color|fill|stroke|stopColor|floodColor|lightingColor)$/.test(name)) {
        const value = node.initializer && ts.isJsxExpression(node.initializer)
          ? node.initializer.expression : node.initializer;
        if (value && ts.isStringLiteralLike(value)) checkColors(value.text, true, report);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
}

function walk(directory: string) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (path === palettePath || simulatorPaths.has(path)) continue;
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile()) {
      const extension = extname(path);
      if (extension === '.css') checkCss(path, readFileSync(path, 'utf8'));
      if (extension === '.tsx' || extension === '.jsx') checkJsx(path, readFileSync(path, 'utf8'));
    }
  }
}

walk('app');
walk('src');
if (failures.length > 0) {
  console.error(['Product style guardrail failed. Reuse src/ui/tokens.css and the starter controls:', ...failures].join('\n'));
  process.exitCode = 1;
} else {
  console.log('Product style guardrail passed.');
}
