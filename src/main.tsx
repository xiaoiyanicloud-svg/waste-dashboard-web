import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { ErrorBoundary, Failure } from './app/ErrorBoundary.tsx'
import { resolveAppConfig } from './config/appConfig.ts'
import { createSource, failureText } from './services/index.ts'
import './styles/theme.css'

function bootstrap() {
  try {
    const config = resolveAppConfig()
    return <App source={createSource(config)} />
  } catch (error) {
    return <Failure message={failureText(error)} retry={() => location.reload()} />
  }
}

createRoot(document.getElementById('root')!).render(<ErrorBoundary>{bootstrap()}</ErrorBoundary>)
