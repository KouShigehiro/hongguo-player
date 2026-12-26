/**
 * 打包前对 electron-builder 自带 WiX 模板做两处修正（幂等，可重复执行）：
 *
 * 1) 代码页：模板声明 <Product Codepage="65001">，当前 WiX 4 构建无法把 65001
 *    写进 MSI 数据库，light.exe 仍按 1252(西文) 处理，中文产品名会报 LGHT0311。
 *    改为 936(GBK) 并同步 <Package> 的 SummaryCodepage。
 *
 * 2) 文件关联：electron-builder 默认生成「广告式关联」(Advertise="yes")，
 *    卸载时 Windows Installer 会把整个 HKLM\Software\Classes\.mp4 键删除，
 *    连带清掉其它播放器写入的 OpenWithProgids。这里改用普通 Registry 行：
 *    安装只新增自己的 ProgId 与 OpenWithProgids 值，卸载只删自己的值，
 *    ForceDeleteOnUninstall="no" 保证共享扩展键不被删除。
 *    因此 electron-builder.yml 中不再配置 fileAssociations。
 *
 * 该脚本不修改项目源码，只改 node_modules 内的模板副本。
 */
const fs = require('node:fs')
const path = require('node:path')

const templatePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'app-builder-lib',
  'templates',
  'msi',
  'template.xml'
)

if (!fs.existsSync(templatePath)) {
  console.warn('[patch-wix] 未找到 WiX 模板，跳过：', templatePath)
  process.exit(0)
}

/** 注册到「打开方式」的扩展名与显示名称 */
const EXTENSIONS = [
  ['mp4', '红果播放器视频文件'],
  ['mkv', '红果播放器视频文件'],
  ['mov', '红果播放器视频文件'],
  ['webm', '红果播放器视频文件'],
  ['avi', '红果播放器视频文件']
]

function buildAssocComponent() {
  return EXTENSIONS.map(([ext, label]) => {
    const progId = `KouShigehiro.HongguoPlayer.${ext}`
    return [
      `      <Component Id="FileAssoc_${ext}" Guid="*">`,
      `        <RegistryKey Root="HKCR" Key=".${ext}\\OpenWithProgids" ForceDeleteOnUninstall="no">`,
      `          <RegistryValue Type="string" Name="${progId}" Value="" KeyPath="yes"/>`,
      '        </RegistryKey>',
      `        <RegistryKey Root="HKCR" Key="${progId}">`,
      `          <RegistryValue Type="string" Value="${label}"/>`,
      '          <RegistryKey Key="DefaultIcon">',
      '            <RegistryValue Type="string" Value="[#mainExecutable],0"/>',
      '          </RegistryKey>',
      '          <RegistryKey Key="shell\\open\\command">',
      '            <RegistryValue Type="string" Value="&quot;[#mainExecutable]&quot; &quot;%1&quot;"/>',
      '          </RegistryKey>',
      '        </RegistryKey>',
      '      </Component>'
    ].join('\n')
  }).join('\n')
}

let source = fs.readFileSync(templatePath, 'utf8')
let patched = source
// Product 的数据库代码页：65001 在当前 WiX 4 构建中不生效，统一改成 936
patched = patched.replace(/Codepage="65001"/, 'Codepage="936"')
// Package 的摘要信息代码页，容忍已有的空格/属性顺序差异
patched = patched.replace(
  /<Package Compressed="yes" InstallerVersion="500"\s*\/>/,
  '<Package Compressed="yes" InstallerVersion="500" SummaryCodepage="936"/>'
)
// 把自定义文件关联组件挂到 ProductComponents 组（该组已绑定 APPLICATIONFOLDER）
if (!patched.includes('Id="FileAssoc_mp4"')) {
  patched = patched.replace('      {{-files}}', `      {{-files}}\n${buildAssocComponent()}`)
}

if (patched === source) {
  console.log('[patch-wix] 模板已是最新状态，无需修改')
  process.exit(0)
}
if (!/Codepage="936"/.test(patched) || !/SummaryCodepage="936"/.test(patched)) {
  console.warn('[patch-wix] 未能同时匹配 Product/Package 节点，请检查 electron-builder 版本')
  process.exit(1)
}
if (!/Id="FileAssoc_mp4"/.test(patched)) {
  console.warn('[patch-wix] 未能注入文件关联组件，请检查模板结构')
  process.exit(1)
}

fs.writeFileSync(templatePath, patched, 'utf8')
console.log('[patch-wix] 已应用代码页(936)与普通注册表式文件关联')
