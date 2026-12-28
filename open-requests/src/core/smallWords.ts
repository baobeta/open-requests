import type { Language } from './languages.ts'

const wordsOf = (text: string): string[] => text.trim().split(/\s+/)

export const SMALL_WORDS: Record<Language, string[]> = {
  english: wordsOf(`
    a about all also am an and any are as at be been but by can come could dear did do does door for from had has have
    hello if in is it its kind know me met my no not of on only or our over per please regards should so some still ten
    than thank thanks that the their them there these they this those to us was we were what when where which who will
    with would yes yet you your
  `),
  german: wordsOf(`
    aber alle als also am an auch auf aus bei bis bitte da dank das dass dem den der des die diese dieser durch ein eine
    einem einen einer es für guten haben hat hatte ich ihnen ihr ihre ihren im in ist kann kein keine können könnte man
    mich mir mit nach nicht noch nur ob oder schon sehr sich sie sind so sobald über um und uns unser unsere vielen vom
    von vor war warum was wenn werden wie will wir wird wo wurde zu zum zur
    freundlichen gruß grüße hallo tag viele welche welchen welcher welches
  `),
  french: wordsOf(`
    a après au aussi aux avant avec avez avons bien bonjour car ce cela ces cette comme cordialement dans de des dès du elle en encore est et
    été être il ils je la le les leur mais merci moi mon ne nos notre nous on ont ou où par pas plus pour qu que quel
    quelle qui sa sans se ses si son sont sur très un une vos votre vous y
    bonne journée madame monsieur quand quels quelles
  `),
  spanish: wordsOf(`
    al antes aún buenos cada como cómo con cual cuál cuando cuándo de del desde días donde dónde el en entre es ese eso esta está están este esto
    estos gracias ha han hasta hay hemos hola la las le les lo los más me mi muy no nos nosotros o para pero por porque puede que
    qué saludos se si sí sin sobre son su sus también tiene todavía un una usted ustedes vosotros y ya
    atentamente estimada estimado saludo
  `),
  dutch: wordsOf(`
    aan al als bedankt beste bij dag dan dank dat de deze die dit door een en er geen graag groet had hallo hebben hebt
    heeft het hoe ik in is je jij jouw jullie kan kunnen kunt maar met mij moet naar niet nog nu of om ons onze ook op
    over te tot u uit uw van voor waar wanneer was wat we wel werd wie wij worden wordt zal zijn zo zodra zullen
    geachte goedemiddag goedemorgen kun vriendelijke welke
  `),
  polish: wordsOf(`
    a aby ale będzie być był była było bardzo czy dla do dobry dzień dziękuję dziękujemy gdy i ich jak jaka jaki jakie
    jego jeszcze jest jeśli już która które który ma mają mi mnie na nam nas nie o od oraz pan pani państwa po
    pozdrawiam proszę prosimy przed przez przy są się szanowna szanowni szanowny ta tak te tego ten to tylko tym w we z
    za ze że żeby
    kiedy poważaniem
  `),
}

export const SMALL_WORDS_OF_OTHER_LANGUAGES: string[][] = [
  wordsOf(`
    a abbiamo al alla anche buongiorno che ci come con cordiali da dal dei del della delle di e è gli grazie ha ho i il
    in io la le lo ma mi nel nella non nostra nostro o per più questa questo se si sono su un una vi vostra vostro
  `),
  wordsOf(`
    a ao aos as até antes boa bom cada com como da das de do dos e é em entre esta estão este está foi há já mais mas me muito na não nas no nos
    nossa o olá obrigada obrigado os para pela pelo por qual que se sem seu são também temos um uma você à
  `),
  wordsOf(`
    af alle at av da de deg den der deres det dig din du eller en er et for fra har hej hei hilsen hva hvad hvis hvor i
    ikke jeg kan med meg men mig nå når og også om on op oss på sig så skal som tak takk til var vår vi vil være
  `),
  wordsOf(`
    att av de den det din du där efter ej eller en er ett för från han har hej hur här i in inte jag kan med men mig
    måste ni nu när och också om oss på ska som så tack till upp ut var vad vår vi vid är än
  `),
  wordsOf(`
    a ale by být byl bude co dobrý do ho i jak jako jsem jsme jsou je již jen k která které který mít na nám nás není o
    od po pro prosím proto s se si tak to u už v vám vás za ze z že
  `),
  wordsOf(`
    a al als amb aquest aquesta aquestes aquests això avui bon com de del dels des dia el els em en encara ens és està
    estan fins gràcies ha han hem i la les li més molt no nostra nostre o on pel pels per però perquè podeu qual quan
    què quin quina salutacions sense seu seva si són també té tenim un una us vam vostè vostra vostre
  `),
  wordsOf(`
    ako ali alebo bi bili bio biti bo bodo će čaka da dan deň do dober dobar dobrý ďakujem gdje hvala i ili iz ja je još jer kada kako
    kao kdaj ki ktorá ktoré ktorý koja koje koji kot lahko lijep môžete možete na nakon ne nego nije niti ob od pa po
    poštovani pozdrav pre pri s sa sam samo se si smo sme sú što su so spoštovani ste šta ta ter to u už uz v vam vaš vaša vaše
    za z že
  `),
]

export const LETTERS_OF_ONE_LANGUAGE: Partial<Record<Language, string>> = {
  german: 'ß',
  french: 'œ',
  spanish: 'ñ',
  polish: 'ąęłśżź',
}
