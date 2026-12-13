import { beforeEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ThemeToggle from '../../components/common/ThemeToggle/ThemeToggle'
import { ThemeProvider, useTheme } from '../../contexts/ThemeContext'
import { auditAccessibility } from '../support/shell'

const Appearance = () => <output role="status">{useTheme().appearance}</output>
const mount = () => render(<ThemeProvider><ThemeToggle /><Appearance /></ThemeProvider>)

describe('theme controls', () => {
    beforeEach(() => localStorage.clear())

    it('starts dark, changes appearance by keyboard, and restores the choice after remounting', async () => {
        const user = userEvent.setup()
        const view = mount()
        const button = screen.getByRole('button', { name: 'Switch to light mode' })
        expect(screen.getByRole('status')).toHaveTextContent('dark')
        expect(await auditAccessibility(view.container)).toHaveNoViolations()
        await user.tab()
        expect(button).toHaveFocus()
        await user.keyboard(' ')
        expect(screen.getByRole('status')).toHaveTextContent('light')
        expect(button).toHaveAccessibleName('Switch to dark mode')
        expect(localStorage.getItem('theme-preference')).toBe('light')

        view.unmount()
        mount()
        expect(screen.getByRole('status')).toHaveTextContent('light')
        screen.getByRole('button', { name: 'Switch to dark mode' }).focus()
        await user.keyboard('{Enter}')
        expect(screen.getByRole('status')).toHaveTextContent('dark')
        expect(screen.getByRole('button')).toHaveAccessibleName('Switch to light mode')
        expect(localStorage.getItem('theme-preference')).toBe('dark')
    })

    it('follows a preference changed or cleared in another tab', () => {
        mount()
        localStorage.setItem('theme-preference', 'light')
        fireEvent(window, new StorageEvent('storage', {
            key: 'theme-preference', newValue: 'light', storageArea: localStorage,
        }))
        expect(screen.getByRole('status')).toHaveTextContent('light')

        localStorage.clear()
        fireEvent(window, new StorageEvent('storage', { storageArea: localStorage }))
        expect(screen.getByRole('status')).toHaveTextContent('dark')
        expect(localStorage.getItem('theme-preference')).toBeNull()
    })
})
