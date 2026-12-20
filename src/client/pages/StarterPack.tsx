import { useParams } from 'react-router-dom'
import { usePetHost } from '../pet/host'
import { PackView } from '../prototype/PackView'
import PrototypeLayout from '../prototype/Layout'

function StarterPack() {
  const { blockId } = useParams()
  const { openChat } = usePetHost()
  return (
    <PrototypeLayout>
      <PackView blockId={blockId} onBack={openChat} />
    </PrototypeLayout>
  )
}

export default StarterPack
