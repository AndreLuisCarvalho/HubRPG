import { useEffect, useState } from 'react';
import { useConta } from '../conta/conta';
import { COPIAS, fazerBackup, prepararDrive } from './backup';
import Restaurar from './Restaurar';
import styles from './BackupDrive.module.scss';

/** O botão "Fazer backup no Drive" (só para o dono do site); comRestaurar: também devolver campanhas */
export default function BackupDrive({ comRestaurar = false }) {
  const { usuario } = useConta();
  const [pedirAcesso, setPedirAcesso] = useState(null);
  const [situacao, setSituacao] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  // O Google é carregado antes: a janela dele só abre se for chamada direto no clique
  useEffect(() => {
    let ativo = true;
    prepararDrive(usuario.email)
      .then((pedir) => ativo && setPedirAcesso(() => pedir))
      .catch((e) => ativo && setErro(e.message));
    return () => { ativo = false; };
  }, [usuario.email]);

  async function fazer() {
    setErro('');
    setOcupado(true);
    try {
      const token = await pedirAcesso();
      const { tamanho } = await fazerBackup(token, setSituacao);
      const mb = (tamanho / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
      setSituacao(`Backup salvo na pasta “HubRPG backups” (${mb} MB).`);
    } catch (e) {
      setSituacao('');
      setErro(e.message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className={styles.backup}>
      <button type="button" disabled={!pedirAcesso || ocupado} onClick={fazer}>
        {ocupado ? 'Fazendo backup…' : 'Fazer backup no Drive'}
      </button>
      <p aria-live="polite">{situacao || `Ficam guardadas as ${COPIAS} cópias mais novas.`}</p>
      {erro && <p role="alert" data-erro="">{erro}</p>}
      {comRestaurar && <Restaurar pedirAcesso={pedirAcesso} meuId={usuario.id} />}
    </div>
  );
}
