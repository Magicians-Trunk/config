import { camelize } from 'vue';
import { compileScript } from 'vue/compiler-sfc';
import type { SFCDescriptor, SFCScriptBlock } from 'vue/compiler-sfc';

/** The scope id of a compiled block. Nothing keeps the compiled code, so any id does. */
export const SCOPE_ID = 'lint';

/** What Vue's compiler finds that a script gives a template. */
type Found = NonNullable<ReturnType<typeof compileScript>['bindings']>;
/** The names that the scripts of a component give its template, each with its kind. */
export type Bindings = Record<string, Found[string]>;

/** What the scripts of a component give its template, and what the rule can't know of it. */
export interface Given {
  /** The names that the scripts give, each with its kind. */
  bindings: Bindings;
  /** Whether the options of the plain script may give names that `bindings` lacks. */
  otherNames: boolean;
  /** Whether the options of the plain script may give components that `bindings` lacks. */
  otherComponents: boolean;
  /** The name that the component gives itself, by which its template can render it again. */
  ownName?: string;
}

/** What Vue's compiler calls a name that only `defineProps` or `defineModel` gives. */
export const PROP = 'props';

/** The options that give a component names from another module. */
const FROM_ELSEWHERE = ['extends', 'mixins'];
/** The options that give a template names. */
const NAME_OPTIONS = new Set([
  ...FROM_ELSEWHERE,
  'computed',
  'data',
  'inject',
  'methods',
  'props',
  'setup',
]);
/** The options that give a template components. */
const COMPONENT_OPTIONS = new Set([...FROM_ELSEWHERE, 'components']);

/** The nodes of a script's top level, as Vue's compiler parses it. */
type Statements = NonNullable<SFCScriptBlock['scriptAst']>;

/** The options of a component, as an object. */
type Options = Extract<
  Extract<Statements[number], { type: 'ExportDefaultDeclaration' }>['declaration'],
  { type: 'ObjectExpression' }
>;

/** The name of an option, or nothing when the file does not hold it, as for a spread. */
function optionName(option: Options['properties'][number]): string | undefined {
  if (option.type === 'SpreadElement' || option.computed) {
    return undefined;
  }
  const { key } = option;
  if (key.type === 'Identifier') {
    return key.name;
  }
  return key.type === 'StringLiteral' ? key.value : undefined;
}

/** The options in the `defineOptions` call of a `<script setup>` block. */
function definedOptions(statements: Statements): Options | undefined {
  for (const node of statements) {
    if (node.type === 'ExpressionStatement' && node.expression.type === 'CallExpression') {
      const { callee, arguments: given } = node.expression;
      const isMacro = callee.type === 'Identifier' && callee.name === 'defineOptions';
      if (isMacro && given[0]?.type === 'ObjectExpression') {
        return given[0];
      }
    }
  }
  return undefined;
}

/** The name in a component's options, when it is a text. */
function nameIn(options: Options | undefined): string | undefined {
  const option = options?.properties.find((property) => optionName(property) === 'name');
  return option?.type === 'ObjectProperty' && option.value.type === 'StringLiteral'
    ? option.value.value
    : undefined;
}

/**
 * The names of the options that a plain script exports as its default, or nothing when the script
 * does not hold them all. The options may stand in a call, as in `defineComponent({ … })`.
 */
function optionNames(statements: Statements): string[] | undefined {
  const exported = statements.find((node) => node.type === 'ExportDefaultDeclaration');
  if (exported === undefined) {
    return [];
  }
  const { declaration } = exported;
  const options = declaration.type === 'CallExpression' ? declaration.arguments[0] : declaration;
  if (options?.type !== 'ObjectExpression') {
    return undefined;
  }
  const names = options.properties.map(optionName);
  return names.every((name) => name !== undefined) ? names : undefined;
}

/**
 * What the `<script setup>` block of a component, and the plain script beside it, give its template,
 * as Vue's compiler finds it. The compiler throws on a script that it can't compile, such as one
 * whose props are of a type that it can't find. Vue gives a template each prop in camel case, so a
 * prop declared as `foo-bar` is `fooBar`.
 */
export function givenBy(descriptor: SFCDescriptor): Given {
  const { bindings, scriptAst, scriptSetupAst } = compileScript(descriptor, { id: SCOPE_ID });
  const found: Bindings = bindings!;
  const options = optionNames(scriptAst ?? []);
  return {
    bindings: Object.fromEntries(
      Object.entries(found).map(([name, kind]) => [
        String(kind) === PROP ? camelize(name) : name,
        kind,
      ]),
    ),
    ownName: nameIn(definedOptions(scriptSetupAst!)),
    otherNames: options?.some((name) => NAME_OPTIONS.has(name)) ?? true,
    otherComponents: options?.some((name) => COMPONENT_OPTIONS.has(name)) ?? true,
  };
}
