import { readdirSync, readFileSync } from 'node:fs'
import ts from 'typescript'

const findings = []
function inspect(file) {
  const tree = ts.createSourceFile(file, readFileSync(file,'utf8'), ts.ScriptTarget.Latest, true)
  function report(node, rule) {
    const {line} = tree.getLineAndCharacterOfPosition(node.getStart(tree))
    findings.push(`${file}:${line + 1} ${rule}`)
  }
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'eval') {
      report(node,'Avaliação dinâmica de script')
    }
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'Function') {
      report(node,'Construção dinâmica de função')
    }
    if (ts.isJsxAttribute(node) && node.name.getText(tree) === 'dangerouslySetInnerHTML') {
      report(node,'Inserção de HTML bruto em React')
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken
      && ts.isPropertyAccessExpression(node.left) && ['innerHTML','outerHTML'].includes(node.left.name.text)) {
      report(node,'Atribuição direta de HTML a um elemento')
    }
    if (file.startsWith('backend/') && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)
      && ['child_process','node:child_process'].includes(node.moduleSpecifier.text)) {
      report(node,'Execução de subprocessos no backend')
    }
    ts.forEachChild(node,visit)
  }
  visit(tree)
}
for (const directory of ['backend','src']) {
  for (const item of readdirSync(directory,{recursive:true,withFileTypes:true})) {
    if (item.isFile() && /\.(?:mjs|ts|tsx)$/.test(item.name)) inspect(item.parentPath+'/'+item.name)
  }
}
if (findings.length) {
  console.error(findings.join('\n'))
  process.exitCode = 1
} else console.log('Análise estática focalizada concluída.')
