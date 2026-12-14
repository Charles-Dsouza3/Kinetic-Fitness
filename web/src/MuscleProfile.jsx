import profiles from './muscles.json'
import './muscles.css'

function MuscleList({label, muscles}) {
  return <div>
    <dt>{label}</dt>
    <dd>{muscles.length ? muscles.map(name=><span key={name}>{name}</span>) : 'No major secondary mover'}</dd>
  </div>
}

export default function MuscleProfile({id,compact=false}) {
  const {focus,primary,secondary}=profiles[id]
  const content=<>
    <dl className="muscle-roles">
      <MuscleList label="Primary" muscles={primary}/>
      <MuscleList label="Secondary" muscles={secondary}/>
    </dl>
    <small>Secondary muscles assist or stabilize the movement. Emphasis varies with technique.</small>
  </>
  return compact
    ? <details className="muscle-profile"><summary>Muscles worked · {focus}</summary>{content}</details>
    : <section className="muscle-profile" aria-label="Muscles worked"><h3>Muscles worked <em>{focus}</em></h3>{content}</section>
}
