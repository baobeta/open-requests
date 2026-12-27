import type { PageView } from '../../core/pageView.ts'

type PageHeaderProps = {
  view: PageView
  project: string | null
  isSaved: boolean
  onChooseProject: (project: string | null) => void
}

export const PageHeader = ({ view, project, isSaved, onChooseProject }: PageHeaderProps) => (
  <header className="page-header">
    <h1 tabIndex={-1} data-page-title>
      {view.headline}
    </h1>
    {view.detail && <p className="detail">{view.detail}</p>}
    <p className="origin">
      <strong>Finder: {view.finder.name}.</strong> {view.finder.note} {view.origin}.
    </p>
    {view.draftsNote && (
      <p className="origin">
        <strong>{view.draftsNote.title}.</strong> {view.draftsNote.text}
      </p>
    )}
    {!isSaved && (
      <p className="origin">
        <strong>Your choices are not saved.</strong> This browser blocks saving, so they are lost when you close the page.
      </p>
    )}
    {view.projectChoices.length > 0 && (
      <label className="project-choice">
        Project
        <select name="project" value={project ?? ''} onChange={({ target }) => onChooseProject(target.value || null)}>
          {view.projectChoices.map((choice) => (
            <option key={choice.label} value={choice.project ?? ''}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
    )}
  </header>
)
