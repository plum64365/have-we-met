import { Link } from 'react-router-dom'
import { Blob, Logo } from '../components/ui.tsx'
import { useTheme } from '../hooks/useTheme.ts'
import { AVATARS } from '../shared/quiz.ts'

export default function Home() {
  useTheme('purple')
  return (
    <main className="phone home home-simple">
      <Logo />
      <p className="lead">A few games. A few new friends.</p>
      <div className="home-blobs" aria-hidden="true">
        {AVATARS.map((color) => (
          <Blob key={color} color={color} size={46} />
        ))}
      </div>
      <nav className="home-main-actions" aria-label="Choose how to play">
        <Link className="btn btn-big btn-cyan" to="/host">
          Host a game
        </Link>
        <Link className="btn btn-big" to="/play">
          Join a game
        </Link>
        <Link className="btn btn-big btn-white" to="/stories">
          Community stories
        </Link>
      </nav>
      <p className="home-caption">One shared screen. 2–12 people. Something to talk about.</p>
    </main>
  )
}
