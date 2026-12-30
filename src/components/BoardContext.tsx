import { createContext, useContext } from 'react'

export const BoardContext = createContext<{ demo: boolean; issues: Record<string, string>; retry: () => void }>({
  demo: false,
  issues: {},
  retry: () => {}
})

export function useBoard() {
  return useContext(BoardContext)
}
