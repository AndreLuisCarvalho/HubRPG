import { useState } from 'react';
import { reduzirDocumento } from '../../../../services/imagem';
import CampoPov from './CampoPov';
import styles from './Mapas.module.scss';

const LIMITE_IMAGEM = 3.5 * 1024 * 1024;   // a requisição aceita 4 MB

/** Criar / editar um mapa: nome, imagem (opcional: sem ela é um pergaminho em branco) e opções */
// povAtual: a POV que o mapa já tem (undefined enquanto carrega, '' sem POV)
export default function FormMapa({ inicial, povAtual, onSalvar, onCancelar, onExcluir }) {
  const [mapa, setMapa] = useState(inicial);
  const [imagemNova, setImagemNova] = useState(undefined);   // undefined = não mexeu na imagem
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState('mapa');   // 'mapa' | 'descricao'
  const mudar = (campo, valor) => setMapa((m) => ({ ...m, dados: { ...m.dados, [campo]: valor } }));
  const imagem = imagemNova ?? mapa.imagem;
  const [povNova, setPovNova] = useState(undefined);   // undefined = não mexeu na POV
  const pov = povNova ?? (mapa.id ? povAtual : '');

  async function escolher(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      setErro('');
      setLendo(true);
      // Mapas pedem detalhe: lado maior até 2400 px
      let reduzida = await reduzirDocumento(arquivo, 2400, 0.82);
      if (reduzida.length > LIMITE_IMAGEM) reduzida = await reduzirDocumento(arquivo, 1800, 0.75);
      if (reduzida.length > LIMITE_IMAGEM) throw new Error('Imagem pesada demais, mesmo reduzida.');
      setImagemNova(reduzida);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setLendo(false);
    }
  }

  async function enviar(e) {
    e.preventDefault();
    if (!mapa.nome.trim()) return setErro('Dê um nome ao mapa.');
    try {
      setSalvando(true);
      setErro('');
      await onSalvar({ ...mapa, nome: mapa.nome.trim(), imagem: imagemNova }, povNova);
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.formMapa} onSubmit={enviar}>
      <div className={styles.abasForm} role="tablist" aria-label="Seções do mapa">
        <button type="button" role="tab" aria-selected={aba === 'mapa'} onClick={() => setAba('mapa')}>Mapa</button>
        <button type="button" role="tab" aria-selected={aba === 'descricao'} onClick={() => setAba('descricao')}>Descrição</button>
      </div>

      {aba === 'descricao' && (
        <label className={styles.campo}>
          <span>Descrição do mapa</span>
          <textarea
            rows={8}
            value={mapa.dados.descricao ?? ''}
            onChange={(e) => mudar('descricao', e.target.value)}
            placeholder="Como é o lugar, o que há nele, o que os agentes podem encontrar…"
            maxLength={1500}
          />
          <small className={styles.ajuda}>Só você vê. Aparece no cartão que abre ao clicar no mapa, no Roteiro.</small>
        </label>
      )}

      <div style={aba === 'mapa' ? undefined : { display: 'none' }} className={styles.formMapa}>
      <label className={styles.campo}>
        <span>Nome</span>
        <input value={mapa.nome} onChange={(e) => setMapa({ ...mapa, nome: e.target.value })} placeholder="Ex.: Cidade de Santo Berço" maxLength={60} autoFocus />
      </label>

      <div className={styles.campo}>
        <span>Imagem do mapa</span>
        <div className={styles.imagemMapa}>
          {imagem
            ? <img src={imagem} alt="" />
            : <span className={styles.papelVazio}>Sem imagem: pergaminho em branco</span>}
          <div className={styles.botoesImagem}>
            <label className={styles.secundario}>
              {lendo ? 'Lendo…' : imagem ? 'Trocar imagem' : 'Escolher imagem'}
              <input type="file" accept="image/*" onChange={escolher} hidden disabled={lendo} />
            </label>
            {imagem && <button type="button" className={styles.secundario} onClick={() => setImagemNova('')}>Tirar imagem</button>}
          </div>
        </div>
        <small className={styles.ajuda}>Desenho, mapa gerado, foto de um mapa de papel… A imagem é reduzida para até 2400 px.</small>
      </div>

      <CampoPov imagem={pov} onMudar={setPovNova} onErro={setErro} />

      <label className={styles.marcar}>
        <input type="checkbox" checked={mapa.dados.pergaminho} onChange={(e) => mudar('pergaminho', e.target.checked)} />
        Efeito de pergaminho (papel envelhecido e bordas queimadas)
      </label>
      <label className={styles.marcar}>
        <input type="checkbox" checked={Boolean(mapa.dados.usarNevoa)} onChange={(e) => mudar('usarNevoa', e.target.checked)} />
        Usar névoa (o mapa começa coberto; você revela com o pincel)
      </label>
      <label className={styles.marcar}>
        <input type="checkbox" checked={mapa.dados.oculto} onChange={(e) => mudar('oculto', e.target.checked)} />
        Mapa oculto (os jogadores não veem até você mostrar)
      </label>

      </div>

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.botoes}>
        {onExcluir && <button type="button" className={styles.perigo} onClick={onExcluir}>Apagar mapa</button>}
        <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className={styles.primario} disabled={salvando || lendo}>{salvando ? 'Salvando…' : 'Salvar mapa'}</button>
      </div>
    </form>
  );
}
