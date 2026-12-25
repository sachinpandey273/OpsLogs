import { test, vi, expect, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

const incident = {
  _id: '1', title: 'Checkout API returning 502', service: 'checkout-api',
  description: 'Customers cannot finish card payments.', severity: 'High',
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), history: [], status: 'Open'
}
const records = [incident,
  { ...incident, _id: '2', service: 'search', title: 'Checkout queries slow', severity: 'Low' },
  { ...incident, _id: '3', title: 'Timeout', status: 'Investigating' }]
const json = (data, status = 200) => new Response(JSON.stringify(data), { status })
const button = name => screen.getByRole('button', { name })
beforeEach(() => vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => json(records))))

test('rejects whitespace and missing fields without posting', async () => {
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText(incident.title)
  await user.click(button('Report incident'))
  await user.type(screen.getByLabelText('Title'), '     ')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Report incident' }))
  expect(screen.getByLabelText('Title')).toBeInvalid()
  expect(screen.getByText('Choose a severity.')).toBeVisible()
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('combines all filters without changing dashboard totals, handles zero matches and reset', async () => {
  const user = userEvent.setup()
  render(<App />)
  await screen.findByText(incident.title)
  await user.type(screen.getByRole('textbox'), 'CHECKOUT')
  await user.selectOptions(screen.getByLabelText('Severity'), 'High')
  await user.selectOptions(screen.getByLabelText('Status'), 'Open')
  expect(screen.getByText('Showing 1 of 3 incidents')).toBeVisible()
  expect(button(/Open 2/)).toHaveAttribute('aria-pressed', 'true')
  await user.type(screen.getByRole('textbox'), '-unknown')
  expect(screen.getByText('No incidents match your filters')).toBeVisible()
  await user.click(button('Clear filters'))
  expect(screen.getAllByRole('row')).toHaveLength(4)
})

test('failed edits keep the form and unsaved values visible', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByText(incident.title))
  await user.click(button('Edit'))
  await user.type(screen.getByLabelText('Title'), ' again')
  fetch.mockRejectedValueOnce(new Error('Offline'))
  await user.click(button('Save changes'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the API')
  expect(screen.getByLabelText('Title')).toHaveValue(incident.title + ' again')
  expect(button('Save changes')).toBeEnabled()
  expect(screen.queryByText('Changes saved.')).toBeNull()
})

test('offers retry after the first list request fails', async () => {
  const user = userEvent.setup()
  fetch.mockResolvedValueOnce(json({ message: 'Could not load.' }, 500))
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load.')
  await user.click(button('Retry'))
  expect(await screen.findByText(incident.title)).toBeVisible()
})

test('stale status offers a fresh read and the correct next action', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByText(incident.title))
  fetch.mockResolvedValueOnce(json({ message: 'Changed elsewhere.' }, 409))
  await user.click(button('Start investigating'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Changed elsewhere.')
  fetch.mockResolvedValueOnce(json({ ...incident, status: 'Investigating' }))
  await user.click(button('Refresh'))
  expect(button('Resolve incident')).toBeEnabled()
})
