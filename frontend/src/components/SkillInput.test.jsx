import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SkillInput from './SkillInput'

function Harness({ initial = [] }) {
  const [skills, setSkills] = useState(initial)
  return (
    <>
      <SkillInput id="s" value={skills} onChange={setSkills} />
      <output data-testid="value">{JSON.stringify(skills)}</output>
    </>
  )
}

const value = () => JSON.parse(screen.getByTestId('value').textContent)

describe('SkillInput', () => {
  it('adds a skill on Enter', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('textbox'), 'Java{Enter}')
    expect(value()).toEqual(['Java'])
  })

  it('splits pasted comma-separated lists', async () => {
    render(<Harness />)
    const box = screen.getByRole('textbox')
    await userEvent.click(box)
    await userEvent.paste('React.js, MySQL ,Docker')
    await userEvent.keyboard('{Enter}')
    expect(value()).toEqual(['React.js', 'MySQL', 'Docker'])
  })

  it('ignores case-insensitive duplicates and blanks', async () => {
    render(<Harness initial={['Java']} />)
    await userEvent.type(screen.getByRole('textbox'), 'java{Enter}   {Enter}')
    expect(value()).toEqual(['Java'])
  })

  it('removes a skill with its button or with Backspace on an empty input', async () => {
    render(<Harness initial={['Java', 'Python', 'Go']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Remove Python' }))
    expect(value()).toEqual(['Java', 'Go'])
    await userEvent.type(screen.getByRole('textbox'), '{Backspace}')
    expect(value()).toEqual(['Java'])
  })

  it('commits a typed skill when the field loses focus', async () => {
    render(<Harness />)
    await userEvent.type(screen.getByRole('textbox'), 'Kotlin')
    await userEvent.tab()
    expect(value()).toEqual(['Kotlin'])
  })
})
