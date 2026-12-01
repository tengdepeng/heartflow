// 业脉 · 项目表单（新建 / 编辑 / 图标色板 / Esc 放弃草稿）
import { reactive, ref, type Ref } from 'vue'
import { useEscapeDismiss } from '../../composables/useEscapeDismiss'
import type { CareerProject, ProjectStatus } from './career'
import { PROJECT_COLORS, PROJECT_ICONS, STATUS_LABEL } from './career-view-data'

export function useCareerProjectForm(projects: Ref<CareerProject[]>) {
  const projectFormVisible = ref(false)
  const editingProjectId = ref<string | null>(null)
  const projectForm = reactive({
    name: '',
    description: '',
    status: 'active' as ProjectStatus,
    partners: '',
    date: '',
  })

  function openProjectForm(project?: CareerProject) {
    if (project) {
      editingProjectId.value = project.id
      projectForm.name = project.name
      projectForm.description = project.description
      projectForm.status = project.status
      projectForm.partners = project.partners
      projectForm.date = project.date
    } else {
      editingProjectId.value = null
      projectForm.name = ''
      projectForm.description = ''
      projectForm.status = 'active'
      projectForm.partners = ''
      projectForm.date = ''
    }
    projectFormVisible.value = true
  }

  function closeProjectForm() {
    projectFormVisible.value = false
    editingProjectId.value = null
  }

  function saveProjectForm() {
    const name = projectForm.name.trim()
    if (!name) return

    if (editingProjectId.value) {
      const idx = projects.value.findIndex(p => p.id === editingProjectId.value)
      if (idx !== -1) {
        projects.value[idx] = {
          ...projects.value[idx],
          name,
          description: projectForm.description,
          status: projectForm.status,
          statusLabel: STATUS_LABEL[projectForm.status],
          partners: projectForm.partners,
          date: projectForm.date,
        }
      }
    } else {
      const maxId = projects.value.reduce((m, p) => Math.max(m, parseInt(p.id.slice(2), 10) || 0), 0)
      const iconIdx = (maxId + 1) % PROJECT_ICONS.length
      const colorIdx = (maxId + 1) % PROJECT_COLORS.length
      const newProject: CareerProject = {
        id: `p-${String(maxId + 1).padStart(3, '0')}`,
        name,
        icon: PROJECT_ICONS[iconIdx],
        description: projectForm.description,
        color: PROJECT_COLORS[colorIdx],
        status: projectForm.status,
        statusLabel: STATUS_LABEL[projectForm.status],
        partners: projectForm.partners,
        date: projectForm.date,
      }
      projects.value.push(newProject)
    }
    closeProjectForm()
  }

  useEscapeDismiss(() => projectFormVisible.value, closeProjectForm)

  return {
    projectFormVisible, editingProjectId, projectForm,
    openProjectForm, closeProjectForm, saveProjectForm,
  }
}
