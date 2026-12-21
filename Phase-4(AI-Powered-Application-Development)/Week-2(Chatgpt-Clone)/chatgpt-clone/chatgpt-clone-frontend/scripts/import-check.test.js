import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { findImportProblems } from './import-check.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

describe('import hygiene (FE-01: deploy readiness on case-sensitive systems)', () => {
  it('every relative import in src/ resolves with EXACT filename case and no stray whitespace', () => {
    expect(findImportProblems(path.join(root, 'src'))).toEqual([])
  })

  it('catches the two historical bugs (case mismatch, trailing space) - so the check above is meaningful', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fe-import-check-'))
    try {
      fs.mkdirSync(path.join(dir, 'components', 'SideBar'), { recursive: true })
      fs.writeFileSync(path.join(dir, 'components', 'SideBar', 'SideBar.jsx'), 'export default 1\n')
      fs.writeFileSync(path.join(dir, 'components', 'SideBar', 'SideBar.module.css'), '.a{}\n')
      fs.writeFileSync(path.join(dir, 'Good.jsx'), "import S from './components/SideBar/SideBar'\nimport c from './components/SideBar/SideBar.module.css'\n")
      expect(findImportProblems(dir)).toEqual([])

      fs.writeFileSync(path.join(dir, 'WrongCase.jsx'), "import S from './components/Sidebar/Sidebar'\n")
      fs.writeFileSync(path.join(dir, 'Space.jsx'), "import S from './components/SideBar/SideBar.jsx '\n")
      fs.writeFileSync(path.join(dir, 'CssCase.jsx'), "import s from './components/SideBar/Sidebar.module.css'\n")
      fs.writeFileSync(path.join(dir, 'Missing.jsx'), "import S from './nope/Nothing'\n")
      const problems = findImportProblems(dir).join('\n')

      expect(problems).toContain('WrongCase.jsx')
      expect(problems).toContain('Space.jsx')
      expect(problems).toMatch(/Space\.jsx.*whitespace/)
      expect(problems).toContain('CssCase.jsx')
      expect(problems).toContain('Missing.jsx')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
