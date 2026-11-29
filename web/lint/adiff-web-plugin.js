/*
 * The page's own lint rules (loaded by .oxlintrc.json → jsPlugins).
 *
 * no-conditional-spread: `...(x === undefined ? {} : { x })` and `...(ok && { x })` add a key only
 * sometimes. It reads as noise; set the field instead (`x`, or `x: ok ? value : undefined`). Where
 * exactOptionalPropertyTypes objects, declare the field `x?: T | undefined`.
 */

const isEmptyObject = (node) => node?.type === 'ObjectExpression' && node.properties.length === 0

const isConditionalObject = (node) =>
  (node.type === 'ConditionalExpression' &&
    (isEmptyObject(node.consequent) || isEmptyObject(node.alternate))) ||
  (node.type === 'LogicalExpression' &&
    node.operator === '&&' &&
    node.right.type === 'ObjectExpression')

const noConditionalSpread = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Disallow spreading a conditional object to add a key only sometimes' },
    messages: {
      avoid:
        'Set the field instead of spreading a conditional object (`x`, or `x: cond ? value : undefined`). If exactOptionalPropertyTypes objects, declare it `x?: T | undefined`.',
    },
    schema: [],
  },
  create: (context) => ({
    SpreadElement: (node) => {
      if (node.parent?.type === 'ObjectExpression' && isConditionalObject(node.argument)) {
        context.report({ node, messageId: 'avoid' })
      }
    },
  }),
}

export default {
  meta: { name: 'adiff-web' },
  rules: { 'no-conditional-spread': noConditionalSpread },
}
