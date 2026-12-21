import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SideBar from './SideBar'

const items = [
  { id: 1, title: 'Planning a trip 🚀', model: null },
  { id: 2, title: 'Fix the login bug', model: null },
]

const renderBar = (props = {}) => {
  const handlers = {
    onToggle: vi.fn(),
    onQueryChange: vi.fn(),
    onNewChat: vi.fn(),
    onSelect: vi.fn(),
    onRename: vi.fn().mockResolvedValue({}),
    onDelete: vi.fn().mockResolvedValue({}),
    onLoadMore: vi.fn(),
    onRetry: vi.fn(),
  }
  const view = render(
    <SideBar
      open
      isMobile={false}
      chats={{ status: 'ready', items, hasMore: false, error: null, loadingMore: false }}
      activeId={2}
      query=""
      {...handlers}
      {...props}
    />,
  )
  return { ...handlers, ...view }
}

describe('SideBar', () => {
  it('lists chats, marks the open one, and opens a chat on click', async () => {
    const { onSelect } = renderBar()
    expect(screen.getByRole('button', { name: 'Fix the login bug' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Planning a trip 🚀' })).not.toHaveAttribute('aria-current')
    await userEvent.click(screen.getByRole('button', { name: 'Planning a trip 🚀' }))
    expect(onSelect).toHaveBeenCalledWith(1)
  })

  it('"New chat" works', async () => {
    const { onNewChat } = renderBar()
    await userEvent.click(screen.getByRole('button', { name: 'New chat' }))
    expect(onNewChat).toHaveBeenCalledTimes(1)
  })

  it('has no placeholder entries that do nothing (Images / Apps / Deep research / Codex / Projects) and no fake user (FE-13)', () => {
    renderBar()
    for (const label of ['Images', 'Apps', 'Deep research', 'Codex', 'Projects']) expect(screen.queryByText(label)).not.toBeInTheDocument()
    expect(screen.queryByText('AB')).not.toBeInTheDocument()
  })

  it('search reports every keystroke and can be cleared', async () => {
    const { onQueryChange, rerender } = renderBar()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search chats' }), 'a')
    expect(onQueryChange).toHaveBeenLastCalledWith('a')
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()

    rerender(
      <SideBar open isMobile={false} chats={{ status: 'ready', items: [], hasMore: false, error: null, loadingMore: false }} activeId={null} query="zzz" onToggle={() => {}} onQueryChange={onQueryChange} onNewChat={() => {}} onSelect={() => {}} onRename={() => {}} onDelete={() => {}} onLoadMore={() => {}} onRetry={() => {}} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('No chats match “zzz”.')
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onQueryChange).toHaveBeenLastCalledWith('')
  })

  it('shows distinct loading, empty and error states', async () => {
    const { rerender, onRetry } = renderBar({ chats: { status: 'loading', items: [], hasMore: false, error: null, loadingMore: false } })
    expect(screen.getByRole('status', { name: 'Loading chats' })).toBeInTheDocument()

    const common = { open: true, isMobile: false, activeId: null, query: '', onToggle() {}, onQueryChange() {}, onNewChat() {}, onSelect() {}, onRename() {}, onDelete() {}, onLoadMore() {}, onRetry }
    rerender(<SideBar {...common} chats={{ status: 'ready', items: [], hasMore: false, error: null, loadingMore: false }} />)
    expect(screen.getByRole('status')).toHaveTextContent(/No chats yet/)

    rerender(<SideBar {...common} chats={{ status: 'error', items: [], hasMore: false, error: 'Cannot reach the server.', loadingMore: false }} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Cannot reach the server.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('offers "Show more" only when there is more', async () => {
    const { onLoadMore } = renderBar({ chats: { status: 'ready', items, hasMore: true, error: null, loadingMore: false } })
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  describe('rename', () => {
    it('saves a trimmed new title with Enter', async () => {
      const { onRename } = renderBar()
      await userEvent.click(screen.getByRole('button', { name: 'Rename chat "Fix the login bug"' }))
      const input = screen.getByRole('textbox', { name: 'Rename chat "Fix the login bug"' })
      expect(input).toHaveFocus()
      await userEvent.clear(input)
      await userEvent.type(input, '  Login   bug fixed 🎉  {Enter}')
      expect(onRename).toHaveBeenCalledWith(2, 'Login bug fixed 🎉')
      expect(screen.queryByRole('textbox', { name: /Rename chat/ })).not.toBeInTheDocument()
    })

    it('Escape cancels without saving; an unchanged or blank title is not sent', async () => {
      const { onRename } = renderBar()
      await userEvent.click(screen.getByRole('button', { name: 'Rename chat "Fix the login bug"' }))
      await userEvent.type(screen.getByRole('textbox', { name: /Rename chat/ }), 'zzz{Escape}')
      expect(onRename).not.toHaveBeenCalled()

      await userEvent.click(screen.getByRole('button', { name: 'Rename chat "Fix the login bug"' }))
      await userEvent.type(screen.getByRole('textbox', { name: /Rename chat/ }), '{Enter}') // unchanged
      expect(onRename).not.toHaveBeenCalled()
    })

    it('keeps the editor open and shows the server error when saving fails', async () => {
      const onRename = vi.fn().mockRejectedValue(new Error('"title" must be at most 200 characters.'))
      renderBar({ onRename })
      await userEvent.click(screen.getByRole('button', { name: 'Rename chat "Fix the login bug"' }))
      await userEvent.type(screen.getByRole('textbox', { name: /Rename chat/ }), ' x{Enter}')
      expect(await screen.findByRole('alert')).toHaveTextContent('at most 200 characters')
      expect(screen.getByRole('textbox', { name: /Rename chat/ })).toBeInTheDocument()
    })
  })

  describe('delete (always asks first)', () => {
    it('nothing is deleted until the user confirms; Cancel and Escape both back out', async () => {
      const { onDelete } = renderBar()
      await userEvent.click(screen.getByRole('button', { name: 'Delete chat "Planning a trip 🚀"' }))
      const dialog = screen.getByRole('alertdialog')
      expect(dialog).toHaveTextContent('Planning a trip 🚀')
      expect(dialog).toHaveTextContent(/permanently deleted/)
      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus() // safe default

      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Delete chat "Planning a trip 🚀"' }))
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(onDelete).not.toHaveBeenCalled()
    })

    it('confirming deletes exactly that chat', async () => {
      const { onDelete } = renderBar()
      await userEvent.click(screen.getByRole('button', { name: 'Delete chat "Planning a trip 🚀"' }))
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
      expect(onDelete).toHaveBeenCalledTimes(1)
      expect(onDelete).toHaveBeenCalledWith(1)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('a failed delete stays open with the reason, so nothing looks deleted when it was not', async () => {
      const onDelete = vi.fn().mockRejectedValue(new Error('Cannot reach the server.'))
      renderBar({ onDelete })
      await userEvent.click(screen.getByRole('button', { name: 'Delete chat "Fix the login bug"' }))
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
      expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument()
      expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    })

    it('keeps keyboard focus inside the dialog (Tab wraps)', async () => {
      renderBar()
      await userEvent.click(screen.getByRole('button', { name: 'Delete chat "Fix the login bug"' }))
      const dialog = screen.getByRole('alertdialog')
      await userEvent.tab()
      expect(within(dialog).getByRole('button', { name: 'Delete' })).toHaveFocus()
      await userEvent.tab()
      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    })
  })

  it('a collapsed sidebar is removed from the tab order and the accessibility tree', () => {
    renderBar({ open: false })
    expect(document.getElementById('sidebar')).toHaveAttribute('inert')
    expect(document.getElementById('sidebar')).toHaveAttribute('data-open', 'false')
  })

  it('the collapse button is named for what it does on each device', () => {
    const { unmount } = renderBar()
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    unmount()
    renderBar({ isMobile: true })
    expect(screen.getByRole('button', { name: 'Close sidebar' })).toBeInTheDocument()
  })
})
