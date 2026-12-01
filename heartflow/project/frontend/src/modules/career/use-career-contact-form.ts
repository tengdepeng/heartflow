// 业脉 · 联系人表单（新建 / 编辑 / 标签解析 / Esc 放弃草稿）
import { reactive, ref, type Ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import type { CareerContact as Contact, NodeTypeId } from './career'

export function useCareerContactForm(contacts: Ref<Contact[]>) {
  const contactFormVisible = ref(false)
  const editingContactId = ref<string | null>(null)
  const contactForm = reactive({
    name: '',
    role: '',
    tier: 'core' as Contact['tier'],
    nodeType: 'colleague' as NodeTypeId,
    affinity: 5,
    tags: [] as string[],
    note: '',
  })
  const contactFormTags = ref('')

  function openContactForm(contact?: Contact) {
    if (contact) {
      editingContactId.value = contact.id
      contactForm.name = contact.name
      contactForm.role = contact.role
      contactForm.tier = contact.tier
      contactForm.nodeType = contact.nodeType
      contactForm.affinity = contact.affinity
      contactForm.tags = [...contact.tags]
      contactForm.note = contact.note ?? ''
      contactFormTags.value = contact.tags.join(', ')
    } else {
      editingContactId.value = null
      contactForm.name = ''
      contactForm.role = ''
      contactForm.tier = 'core'
      contactForm.nodeType = 'colleague'
      contactForm.affinity = 5
      contactForm.tags = []
      contactForm.note = ''
      contactFormTags.value = ''
    }
    contactFormVisible.value = true
  }

  function closeContactForm() {
    contactFormVisible.value = false
    editingContactId.value = null
  }

  function saveContactForm() {
    const name = contactForm.name.trim()
    if (!name) return

    const tags = contactFormTags.value
      .split(/[,，]/)
      .map(t => t.trim())
      .filter(Boolean)

    if (editingContactId.value) {
      const idx = contacts.value.findIndex(c => c.id === editingContactId.value)
      if (idx !== -1) {
        contacts.value[idx] = {
          ...contacts.value[idx],
          name,
          role: contactForm.role,
          tier: contactForm.tier,
          nodeType: contactForm.nodeType,
          affinity: contactForm.affinity,
          tags,
          note: contactForm.note,
        }
      }
    } else {
      const maxId = contacts.value.reduce((m, c) => Math.max(m, parseInt(c.id.slice(2), 10) || 0), 0)
      const newContact: Contact = {
        id: `c-${String(maxId + 1).padStart(3, '0')}`,
        name,
        role: contactForm.role,
        tier: contactForm.tier,
        nodeType: contactForm.nodeType,
        affinity: contactForm.affinity,
        tags,
        note: contactForm.note || undefined,
      }
      contacts.value.push(newContact)
    }
    closeContactForm()
  }

  // Esc 关闭契约：与项目表单的栈序由调用方 setup 顺序决定（联系人先注册）
  useEscapeDismiss(() => contactFormVisible.value, closeContactForm)

  return {
    contactFormVisible, editingContactId, contactForm, contactFormTags,
    openContactForm, closeContactForm, saveContactForm,
  }
}
