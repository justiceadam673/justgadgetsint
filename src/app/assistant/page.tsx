import type { Metadata } from 'next'
import AssistantChat from '@/components/assistant-chat'

export const metadata: Metadata = {
  title: 'JUSTGadget Assistant | Product Help',
  description:
    'Ask the JUSTGadget assistant about phones, laptops, gadgets, stock, prices and your orders.',
  alternates: { canonical: '/assistant' },
}

export default function AssistantPage() {
  return <AssistantChat />
}
