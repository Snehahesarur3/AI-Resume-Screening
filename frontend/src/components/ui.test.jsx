import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog, ErrorAlert, Pagination, ScoreBar, ScoreRing, StatusBadge } from './ui'
import ScoreBreakdown from './ScoreBreakdown'

describe('ScoreBar', () => {
  it('shows a rounded percentage and exposes it to assistive tech', () => {
    render(<ScoreBar score={78.6} />)
    expect(screen.getByText('79%')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '78.6')
  })

  it('clamps the bar width to 0–100%', () => {
    const { container, rerender } = render(<ScoreBar score={140} />)
    expect(container.querySelector('[role=progressbar] > div').style.width).toBe('100%')
    rerender(<ScoreBar score={-5} />)
    expect(container.querySelector('[role=progressbar] > div').style.width).toBe('0%')
  })

  it('shows a dash for a missing score instead of 0%', () => {
    render(<ScoreBar score={null} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })
})

describe('ScoreRing', () => {
  it('scales its text with the ring size', () => {
    render(<ScoreRing score={100} size={80} />)
    expect(screen.getByText('100%')).toHaveStyle({ fontSize: '16px' })
  })
})

describe('StatusBadge', () => {
  it('humanizes enum statuses', () => {
    render(<StatusBadge status="no_show" />)
    expect(screen.getByText('No Show')).toBeInTheDocument()
  })
})

describe('ErrorAlert', () => {
  it('renders nothing without a message, and a retry button when given', async () => {
    const { container, rerender } = render(<ErrorAlert message="" />)
    expect(container).toBeEmptyDOMElement()
    const retry = vi.fn()
    rerender(<ErrorAlert message="Boom" onRetry={retry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Boom')
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe('ConfirmDialog', () => {
  it('is hidden when closed', () => {
    render(<ConfirmDialog open={false} message="x" onConfirm={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('calls onConfirm / onCancel', async () => {
    const onConfirm = vi.fn().mockResolvedValue()
    const onCancel = vi.fn()
    render(<ConfirmDialog open title="Delete job?" message="Gone forever" confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel} />)
    expect(screen.getByRole('dialog', { name: 'Delete job?' })).toHaveTextContent('Gone forever')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('closes on Escape', async () => {
    const onCancel = vi.fn()
    render(<ConfirmDialog open message="m" onConfirm={vi.fn()} onCancel={onCancel} />)
    await userEvent.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledOnce()
  })
})

describe('Pagination', () => {
  it('disables Previous on the first page and moves forward', async () => {
    const onChange = vi.fn()
    render(<Pagination page={1} pages={3} total={45} onChange={onChange} />)
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onChange).toHaveBeenCalledWith(2)
  })

  it('shows only a result count for a single page', () => {
    render(<Pagination page={1} pages={1} total={1} onChange={vi.fn()} />)
    expect(screen.getByText('1 result')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('ScoreBreakdown', () => {
  it('lists every component with its weight and labels the TF-IDF fallback', () => {
    const analysis = {
      required_skill_score: 75, semantic_score: 62, experience_score: 100, education_score: 50,
      preferred_skill_score: 0, tfidf_score: 38, semantic_method: 'tfidf_fallback',
      weights: { required_skills: 0.4, semantic: 0.3, experience: 0.2, education: 0.1, preferred_skills: 0 },
    }
    render(<ScoreBreakdown analysis={analysis} />)
    expect(screen.getByText('weight 40%')).toBeInTheDocument()
    expect(screen.getByText('weight 30%')).toBeInTheDocument()
    expect(screen.getAllByRole('progressbar')).toHaveLength(6)
    expect(screen.getByText(/TF-IDF fallback/)).toBeInTheDocument()
  })
})
