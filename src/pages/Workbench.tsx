import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import { Button } from '../library'
import FieldInput from '../components/FieldInput'
import ResultPanel from '../components/ResultPanel'
import ScenarioPicker from '../components/ScenarioPicker'
import SectionHead from '../components/SectionHead'

export default function Workbench() {
  const { items, role, runs } = useWorkspace()
  const navigate = useNavigate()
  const [scenarioIndex, setScenario] = useState(0)
  const [values, setValues] = useState({ ...scenarios[0].values })
  const [excluded, setExcluded] = useState<string[]>([])
  const [pickedRunId, setPickedRunId] = useState('')
  const [error, setError] = useState('')
  const run = runs.find(row => row.id === pickedRunId) ?? runs[0]
  function choose(index: number) {
    setScenario(index)
    setValues({ ...scenarios[index].values })
    setError('')
  }
  function toggle(id: string) {
    setExcluded(excluded.includes(id) ? excluded.filter(value => value !== id) : [...excluded, id])
  }
  return <main>
    <SectionHead title={meta.modules[2]} hint="选择方案与输入记录，生成可以复核的结果；再选一份演算结果为共用坡道的小组预约往返。">
      {runs.length > 0 && <label className="field workbench-run-picker"><span>选一份演算结果开场</span>
        <select data-testid="workbench-run-select" value={run?.id ?? ''} onChange={event => setPickedRunId(event.target.value)}>
          {runs.map(row => <option key={row.id} value={row.id}>{row.scenario} · {rowTime(row.at)} · {row.result.headline}</option>)}
        </select>
      </label>}
    </SectionHead>
    <div className="work-grid">
      <form className="panel" noValidate onSubmit={event => {
        event.preventDefault()
        const submitError = workspace.run(values, scenarios[scenarioIndex].name, items.filter(item => !excluded.includes(item.id)).map(item => item.id))
        setError(submitError)
        if (!submitError) setPickedRunId('')
      }}>
        <h2>演算方案</h2><ScenarioPicker active={scenarioIndex} onChoose={choose} />
        <div className="form-grid compact">
          {controls.map(field => <FieldInput key={field.key} field={field} value={values[field.key] ?? ''}
            onValue={value => setValues({ ...values, [field.key]: value })} />)}
        </div>
        <fieldset className="checklist"><legend>输入记录</legend>
          {items.map(item => <label key={item.id}><input type="checkbox" checked={!excluded.includes(item.id)} onChange={() => toggle(item.id)} />{item.name}</label>)}
        </fieldset>
        <div className="actions"><Button primary type="submit" disabled={role === 'reader'}>{meta.action}</Button>
          {run && <Link className="app-link" to="/handoff">转到{meta.modules[3]}</Link>}
        </div>
        {error && <p className="feedback" role="alert">{error}</p>}
      </form>
      {run ? <div className="result-stack">
        <section className="panel booking-entry" data-testid="booking-entry">
          <div className="booking-entry-copy">
            <h2>用这份演算预约坡道往返</h2>
            <p>取结果中的可练区间，填写去程、回程各自用时与滩上停留，系统会找出仍能预约的往返；多标签页同时提交也不会占到同一时段。</p>
          </div>
          <Button primary data-testid="start-booking" onClick={() => navigate(`/booking?runId=${run.id}`)}>以此演算预约往返</Button>
        </section>
        <ResultPanel result={run.result} />
      </div> : <section className="panel"><h2>等待演算</h2><p>{meta.method}</p></section>}
    </div>
  </main>
}
