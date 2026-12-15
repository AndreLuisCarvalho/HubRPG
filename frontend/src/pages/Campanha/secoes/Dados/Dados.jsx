import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PreviaDado from '../../../../components/Dados/PreviaDado';
import { useRolagem } from '../../../../components/Dados/rolagem';
import { useChacoalhar } from '../../../../components/Dados/useChacoalhar';
import { aparencia, COR_PADRAO, corDoNumero, escolhaDoKit, KIT, PALETA, SKINS } from '../../../../components/Dados/skins';
import { guardarImagemDoDado, imagemDoDado, useVersaoDasImagens } from '../../../../components/Dados/imagensDeDado';
import Seletor from '../../../../components/Seletor/Seletor';
import EnviarImagemDoDado from './EnviarImagemDoDado';
import { api } from '../../../../services/api';
import { useConta } from '../../../../conta/conta';
import styles from './Dados.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const TIPOS = { jogador: 'Jogador', npc: 'NPC', monstro: 'Monstro' };
const GRUPOS = [
  { id: 'Elementos', titulo: 'Elementos do Outro Lado' },
  { id: 'Ordem', titulo: 'Temáticas da Ordem' },
];

/**
 * Kits de dados: d4, d6, d8, d10, d12, d20 e d100, cada peça com a sua cor, skin ou imagem própria.
 * - "Meus dados": os 3 kits da CONTA (do e-mail). Valem em todos os agentes dela, em todas as
 *   campanhas, e só a própria conta mexe. O servidor copia o kit em uso para cada agente
 *   (ficha.dados.dado.kit), que é o que as rolagens leem.
 * - O mestre também monta os kits das fichas sem dono (NPCs, monstros), em ficha.dados.dado.
 * Formato: { kits: [{ nome, kit }, ×3], ativo, kit } ("kit" é a cópia do kit em uso).
 */
export default function Dados({ campanha }) {
  const { usuario } = useConta();
  const mestre = campanha.papel === 'mestre';
  const [conta, setConta] = useState(null);   // { dado, imagens: [ids] }
  const [fichas, setFichas] = useState(mestre ? null : []);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useSearchParams();
  const { rolar } = useRolagem();
  const salvando = useRef({});   // um temporizador por kit (salva 350ms depois da última mudança)

  useEffect(() => {
    const efeito = { ativo: true };
    api.meuDado()
      .then((c) => efeito.ativo && setConta(c))
      .catch((e) => efeito.ativo && setErro(e.message));
    // O mestre monta também as fichas sem dono (NPCs e monstros; os agentes usam o kit da conta do jogador)
    if (mestre) {
      api.listarFichas(campanha.id)
        .then((f) => efeito.ativo && setFichas(f.filter((x) => !x.basica && !x.dono_id)))
        .catch((e) => efeito.ativo && setErro(e.message));
    }
    return () => { efeito.ativo = false; };
  }, [campanha.id, mestre]);

  // O que está aberto: 'conta' ou o id de uma ficha sem dono
  const escolhida = busca.get('ficha');
  const fichaAberta = escolhida && escolhida !== 'conta' ? (fichas ?? []).find((f) => f.id === Number(escolhida)) : null;
  const chave = fichaAberta ? fichaAberta.id : 'conta';   // onde ficam as imagens próprias

  // Imagens próprias da ficha aberta (só os ids; cada imagem vem do cache de imagensDeDado)
  const [imagensFicha, setImagensFicha] = useState({ ficha: null, ids: [] });
  const [enviando, setEnviando] = useState(false);
  useVersaoDasImagens();   // redesenha as miniaturas quando uma imagem termina de carregar
  // O chacoalhar rola a peça escolhida; o hook fica aqui em cima (antes dos retornos antecipados)
  const testarPecaRef = useRef(null);
  const chacoalho = useChacoalhar(() => testarPecaRef.current?.());
  useEffect(() => {
    if (!fichaAberta) return undefined;
    const efeito = { ativo: true };
    api.listarImagensDado(fichaAberta.id)
      .then((ids) => efeito.ativo && setImagensFicha({ ficha: fichaAberta.id, ids }))
      .catch(() => efeito.ativo && setImagensFicha({ ficha: fichaAberta.id, ids: [] }));
    return () => { efeito.ativo = false; };
  }, [fichaAberta?.id]);

  if (erro && (!conta || !fichas)) return <p className="erro">{erro}</p>;
  if (!conta || !fichas) return <p className={styles.carregando}>Carregando…</p>;

  const { kits, ativo } = kitsDaFicha(fichaAberta ? fichaAberta.dados?.dado : conta.dado);
  // O kit que está sendo montado (não precisa ser o que está em uso)
  const editando = [0, 1, 2].includes(Number(busca.get('kit'))) && busca.get('kit') !== null ? Number(busca.get('kit')) : ativo;
  const estilo = { kit: kits[editando].kit };
  const peca = KIT.includes(Number(busca.get('peca'))) ? Number(busca.get('peca')) : 20;
  const escolha = escolhaDoKit(estilo, peca);
  const skin = SKINS.find((s) => s.id === escolha.skin);

  const irPara = (mudancas) => {
    const proxima = new URLSearchParams(busca);
    Object.entries(mudancas).forEach(([k, v]) => proxima.set(k, String(v)));
    setBusca(proxima, { replace: true });
  };

  const titulo = fichaAberta ? fichaAberta.nome : usuario.nome;

  function salvar(novo) {
    clearTimeout(salvando.current[chave]);
    if (!fichaAberta) {
      setConta((c) => ({ ...c, dado: novo }));
      salvando.current.conta = setTimeout(() => {
        api.salvarMeuDado(novo).catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
      }, 350);
      return;
    }
    const id = fichaAberta.id;
    setFichas((lista) => lista.map((f) => (f.id === id ? { ...f, dados: { ...f.dados, dado: novo } } : f)));
    salvando.current[id] = setTimeout(() => {
      api.atualizarFicha(id, { dados: { dado: novo } }).catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
    }, 350);
  }

  // Guarda os três kits; "kit" (o que as rolagens leem) é sempre a cópia do kit em uso
  const salvarKits = (novos, emUso = ativo) => salvar({ kits: novos, ativo: emUso, kit: novos[emUso].kit });
  const mudarKit = (mudar) => salvarKits(kits.map((k, i) => (i === editando ? mudar(k) : k)));

  // O kit em edição completo (o formato antigo, uma cor para tudo, vira um kit com todas as peças iguais)
  const kitAtual = () => Object.fromEntries(KIT.map((l) => [`d${l}`, escolhaDoKit(estilo, l)]));
  const mudarPeca = (nova) => mudarKit((k) => ({ ...k, kit: { ...kitAtual(), [`d${peca}`]: nova } }));
  const aplicarATodos = () => mudarKit((k) => ({ ...k, kit: Object.fromEntries(KIT.map((l) => [`d${l}`, escolha])) }));
  const renomear = (nome) => mudarKit((k) => ({ ...k, nome }));
  const usarEste = () => salvarKits(kits, editando);

  // Imagem própria na peça (a aresta fica escura; uma cor escolhida depois tira a imagem)
  // Regra: uma imagem própria por kit. Escolher outra troca a imagem em todas as peças deste kit
  // que já usavam uma (cada uma mantém a cor da aresta)
  const usarImagem = (id) => mudarKit((k) => {
    const completo = kitAtual();
    const novo = Object.fromEntries(Object.entries(completo).map(([nomePeca, p]) => (
      [nomePeca, p?.imagem ? { ...p, imagem: id, ficha: chave } : p]
    )));
    return { ...k, kit: { ...novo, [`d${peca}`]: { imagem: id, ficha: chave } } };
  });
  // A imagem que este kit usa (se usa alguma)
  const imagemDoKit = Object.values(kits[editando].kit).find((p) => p?.imagem)?.imagem ?? null;
  const idsDaFicha = fichaAberta ? (imagensFicha.ficha === fichaAberta.id ? imagensFicha.ids : []) : conta.imagens;

  async function enviarImagem(dataUrl) {
    if (fichaAberta) {
      const { id } = await api.enviarImagemDado(fichaAberta.id, dataUrl);
      guardarImagemDoDado(fichaAberta.id, id, dataUrl);
      setImagensFicha((atual) => ({ ficha: fichaAberta.id, ids: [...(atual.ficha === fichaAberta.id ? atual.ids : []), id] }));
      usarImagem(id);
      return;
    }
    const { id } = await api.enviarMinhaImagemDado(dataUrl);
    guardarImagemDoDado('conta', id, dataUrl);
    setConta((c) => ({ ...c, imagens: [...c.imagens, id] }));
    usarImagem(id);
  }

  async function apagarImagem(id) {
    if (!(await confirmar({ titulo: 'Apagar esta imagem?', texto: 'As peças que usam ela voltam para a cor.', confirmar: 'Apagar', perigo: true }))) return;
    try {
      if (fichaAberta) {
        await api.apagarImagemDado(fichaAberta.id, id);
        setImagensFicha((atual) => ({ ...atual, ids: atual.ids.filter((x) => x !== id) }));
        if (escolha.imagem === id) mudarPeca({ cor: COR_PADRAO });
      } else {
        // O servidor já tira a imagem de todas as peças dos kits da conta
        await api.apagarMinhaImagemDado(id);
        setConta(await api.meuDado());
      }
    } catch (e) {
      setErro(`Não foi possível apagar: ${e.message}`);
    }
  }

  // Testes: a peça escolhida (o d20 num teste, as outras num dano) e o kit inteiro de uma vez
  const testarPeca = () => rolar(peca === 20
    ? { titulo, subtitulo: 'Teste do d20', formula: '3d20', tipo: 'teste', estilo }
    : { titulo, subtitulo: `Teste do d${peca}`, partes: [{ formula: `2d${peca}` }], tipo: 'dano', estilo });
  testarPecaRef.current = testarPeca;
  const testarKit = () => rolar({
    titulo,
    subtitulo: 'O kit inteiro',
    partes: [{ formula: KIT.map((l) => `1d${l}`).join('+') }],
    tipo: 'dano',
    estilo,
  });

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Dados</h1>
        <p>
          {fichaAberta
            ? `Kits de ${fichaAberta.nome}: até 3 (d4, d6, d8, d10, d12, d20 e d100, cada peça com a sua cor ou skin); o kit em uso vale nas rolagens dela.`
            : 'Seus kits são da sua conta: só você vê e mexe aqui, e o kit em uso vale em todos os seus agentes, em todas as campanhas. Na mesa, todos veem a skin quando você rola.'}
        </p>
      </header>

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.grade}>
          {/* ---------- Vitrine ---------- */}
          <div className={styles.vitrine}>
            <PreviaDado estilo={estilo} selecionado={peca} className={styles.previaGrande} />
            <div className={styles.testar}>
              <button type="button" className={styles.primario} onClick={testarPeca}>Rolar o d{peca}</button>
              <button type="button" onClick={testarKit}>Rolar o kit inteiro</button>
            </div>
            {chacoalho.suportado && (
              <p className={styles.dica}>
                {chacoalho.liberado
                  ? `Chacoalhe o aparelho para rolar o d${peca}.`
                  : <button type="button" onClick={chacoalho.pedirPermissao}>Ativar o chacoalhar para rolar</button>}
              </p>
            )}
            <p className={styles.dica}>
              Dano de elemento (Sangue, Morte, Conhecimento, Energia, Medo) cai com a skin do elemento,
              qualquer que seja o kit. O d100 é o d10 das dezenas: ele rola junto com o d10.
            </p>

            {/* Ficha e kits embaixo da vitrine, lado a lado */}
            <div className={styles.fichaEKits}>
            {/* O mestre escolhe entre os próprios dados e os das fichas sem dono */}
            {mestre && fichas.length > 0 && (
              <div className={styles.bloco}>
                <h2>De quem</h2>
                <Seletor
                  rotulo="De quem são os dados"
                  valor={fichaAberta ? fichaAberta.id : 'conta'}
                  opcoes={[
                    { valor: 'conta', rotulo: 'Meus dados', detalhe: 'Conta' },
                    ...fichas.map((f) => ({ valor: f.id, rotulo: f.nome, detalhe: TIPOS[f.tipo] })),
                  ]}
                  onMudar={(id) => {
                    const proxima = new URLSearchParams(busca);
                    proxima.set('ficha', String(id));
                    proxima.delete('kit');   // a outra ficha abre no kit em uso dela
                    setBusca(proxima, { replace: true });
                  }}
                />
              </div>
            )}

            {/* Três kits: um em uso nas rolagens, os outros guardados para trocar */}
            <div className={styles.bloco}>
              <h2>{fichaAberta ? 'Kits da ficha' : 'Meus kits'}</h2>
              <div className={styles.kits} role="tablist" aria-label={fichaAberta ? 'Kits da ficha' : 'Meus kits'}>
                {kits.map((k, i) => (
                  <button
                    key={i}
                    type="button"
                    role="tab"
                    aria-selected={i === editando}
                    onClick={() => irPara({ kit: i })}
                  >
                    <span className={styles.miniKit} aria-hidden="true">
                      {[20, 6, 4].map((l) => {
                        const ap = aparencia({ kit: k.kit }, l);
                        return <i key={l} style={{ '--base': ap.base, '--aresta': ap.aresta }} />;
                      })}
                    </span>
                    <b>{k.nome || `Kit ${i + 1}`}</b>
                    {i === ativo && <small>Em uso</small>}
                  </button>
                ))}
              </div>
              <div className={styles.kitLinha}>
                <input
                  value={kits[editando].nome}
                  onChange={(e) => renomear(e.target.value)}
                  maxLength={20}
                  placeholder={`Kit ${editando + 1}`}
                  aria-label="Nome do kit"
                />
                {editando === ativo ? (
                  <span className={styles.emUso}>✓ Em uso nas rolagens</span>
                ) : (
                  <button type="button" className={styles.usarKit} onClick={usarEste}>Usar este kit</button>
                )}
              </div>
            </div>
            </div>
          </div>

          {/* ---------- Escolhas da peça ---------- */}
          <div className={styles.controles}>
            <div className={styles.bloco}>
              <h2>Peça do kit</h2>
              <div className={styles.pecas} role="tablist" aria-label="Peça do kit">
                {KIT.map((l) => {
                  const ap = aparencia(estilo, l);
                  return (
                    <button
                      key={l}
                      type="button"
                      role="tab"
                      aria-selected={l === peca}
                      onClick={() => irPara({ peca: l })}
                      style={{ '--base': ap.base, '--aresta': ap.aresta, '--numero': ap.numero }}
                    >
                      <span className={styles.amostraPeca} aria-hidden="true" />
                      d{l}
                    </button>
                  );
                })}
              </div>
              <button type="button" className={styles.todos} onClick={aplicarATodos}>
                Usar o visual do d{peca} no kit inteiro
              </button>
            </div>

            <div className={styles.bloco}>
              <h2>Cor do d{peca}</h2>
              <Cores valor={skin || escolha.imagem ? null : escolha.cor ?? COR_PADRAO} onMudar={(cor) => mudarPeca({ cor })} />
              {(skin || escolha.imagem) && <p className={styles.dica}>Escolher uma cor tira a skin desta peça.</p>}
            </div>

            <div className={styles.bloco}>
              <h2>Skin do d{peca}</h2>
              <button
                type="button"
                className={styles.semSkin}
                aria-pressed={!skin && !escolha.imagem}
                onClick={() => mudarPeca({ cor: escolha.cor ?? COR_PADRAO })}
              >
                Sem skin (usar a cor)
              </button>

              {/* Personalizadas: imagens próprias da ficha (até 3, uma por kit) e o "+" para enviar outra */}
              <div className={styles.grupo}>
                <h3>Personalizadas <small className={styles.regra}>1 imagem por kit</small></h3>
                {imagemDoKit && idsDaFicha.length > 1 && (
                  <p className={styles.dica}>Este kit usa a Imagem {idsDaFicha.indexOf(imagemDoKit) + 1}. Escolher outra troca em todas as peças dele.</p>
                )}
                <div className={styles.skins}>
                  {idsDaFicha.map((id) => {
                    const img = imagemDoDado(chave, id);
                    return (
                      <div key={id} className={styles.personalizada}>
                        <button
                          type="button"
                          aria-pressed={escolha.imagem === id}
                          onClick={() => usarImagem(id)}
                          title="Usar esta imagem na peça"
                        >
                          <span className={styles.amostraFoto} aria-hidden="true">
                            {img && <img src={img.src} alt="" />}
                            <b>20</b>
                          </span>
                          Imagem {idsDaFicha.indexOf(id) + 1}
                        </button>
                        <button type="button" className={styles.apagarFoto} onClick={() => apagarImagem(id)} aria-label="Apagar esta imagem" title="Apagar">✕</button>
                      </div>
                    );
                  })}
                  {idsDaFicha.length < 3 && (
                    <button type="button" className={styles.novaFoto} onClick={() => setEnviando(true)} title="Enviar uma imagem própria para os dados">
                      <span className={styles.amostraMais} aria-hidden="true">+</span>
                      Personalizada
                    </button>
                  )}
                </div>
              </div>
              <EnviarImagemDoDado aberto={enviando} onFechar={() => setEnviando(false)} onPronto={enviarImagem} />
              {GRUPOS.map((grupo) => (
                <div key={grupo.id} className={styles.grupo}>
                  <h3>{grupo.titulo}</h3>
                  <div className={styles.skins}>
                    {SKINS.filter((s) => s.grupo === grupo.id).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={escolha.skin === s.id}
                        onClick={() => mudarPeca({ skin: s.id })}
                        style={{ '--base': s.base, '--aresta': s.aresta, '--numero': s.numero }}
                      >
                        <span className={styles.amostra} aria-hidden="true">20</span>
                        {s.nome}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
    </section>
  );
}

/*
 * Os três kits da ficha: { kits: [{ nome, kit }, ×3], ativo }. Ficha antiga (um kit só, ou o
 * formato de uma cor para tudo) vira o Kit 1 em uso; os vazios começam com a cor padrão.
 */
function kitsDaFicha(dado) {
  const ativo = [0, 1, 2].includes(dado?.ativo) ? dado.ativo : 0;
  const atual = Object.fromEntries(KIT.map((l) => [`d${l}`, escolhaDoKit(dado, l)]));
  const kits = [0, 1, 2].map((i) => {
    const guardado = dado?.kits?.[i];
    if (guardado) return { nome: guardado.nome ?? `Kit ${i + 1}`, kit: guardado.kit ?? {} };
    return { nome: `Kit ${i + 1}`, kit: i === ativo ? atual : {} };
  });
  return { kits, ativo };
}

// Paleta pronta + cor livre
function Cores({ valor, onMudar }) {
  const livre = valor && !PALETA.includes(valor);
  return (
    <div className={styles.cores} role="radiogroup">
      {PALETA.map((cor) => (
        <button
          key={cor}
          type="button"
          role="radio"
          aria-checked={valor === cor}
          aria-label={`Cor ${cor}`}
          style={{ '--c': cor, '--marca': corDoNumero(cor) }}
          onClick={() => onMudar(cor)}
        />
      ))}
      <label
        className={styles.livre}
        title="Outra cor"
        style={livre ? { '--c': valor, '--marca': corDoNumero(valor) } : undefined}
        aria-checked={Boolean(livre)}
      >
        <input type="color" value={valor ?? COR_PADRAO} onChange={(e) => onMudar(e.target.value)} aria-label="Outra cor" />
        <span aria-hidden="true">{livre ? '✓' : '+'}</span>
      </label>
    </div>
  );
}
