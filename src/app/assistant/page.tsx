import type { Metadata } from 'next'
import AssistantChat from '@/components/assistant-chat'

export const metadata: Metadata = {
  title: 'JUSTGadget Assistant | Product Help',
  description:
    'Ask the JUSTGadget shopping assistant about listed products or request a gadget.',
}

export default function AssistantPage() {
  return <AssistantChat />
}
