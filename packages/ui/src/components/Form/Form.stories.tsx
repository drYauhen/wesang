import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type FormEvent } from 'react'
import { Button } from '../Button'
import { TextField } from '../TextField'
import { Form } from './Form'

const meta = {
  title: 'Forms/Form',
  component: Form,
} satisfies Meta<typeof Form>

export default meta
type Story = StoryObj<typeof meta>

/** Errors from a server (or shared validation) land on fields by `name`. */
function ServerErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const next: Record<string, string> = {}
    if (!String(data.get('title')).trim()) next.title = 'Title is required.'
    if (!String(data.get('url')).startsWith('https://')) next.url = 'Enter a full link starting with https://'
    setErrors(next)
  }
  return (
    <Form validationBehavior="aria" validationErrors={errors} onSubmit={onSubmit} style={{ width: 320 }}>
      <TextField name="title" label="Title" />
      <TextField name="url" label="URL" placeholder="https://" />
      <Button type="submit">Save</Button>
    </Form>
  )
}

export const WithServerErrors: Story = { render: () => <ServerErrors /> }
