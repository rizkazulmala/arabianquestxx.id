import React, { useEffect, useState } from 'react';
import {
  Home, BookOpen, Gamepad2, Target, Trophy, Leaf, Backpack, Settings,
  Search, Coins, Gem, Bell, ChevronRight, ArrowLeft, Volume2, CheckCircle,
  LogOut, Plus, Menu, ShieldCheck, Star, Play, Lock, RefreshCw,
  Users, CalendarDays, Sun, BookMarked, Zap, X, Crown, Headphones, Mic,
  Pencil, BarChart3, Map, Sprout, Heart,
  Sparkles,
} from 'lucide-react';
import { db, ready, googleLogin, isGoogleAccount, recoverAuthSession } from './supabase';
import { worlds, sample } from './content';

const navItems = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'materials', label: 'Materi', icon: BookOpen },
  { id: 'game', label: 'Main Game', icon: Gamepad2 },
  { id: 'map', label: 'Peta Petualangan', icon: Map },
  { id: 'challenges', label: 'Tantangan', icon: Target },
  { id: 'leaderboard', label: 'Peringkat', icon: Trophy },
  { id: 'collection', label: 'Koleksi Tanaman', icon: Leaf },
  { id: 'inventory', label: 'Inventaris', icon: Backpack },
];

const plants = [
  { id: 'sun', name: 'Bunga Matahari', short: 'Matahari', emoji: '🌻', cost: 50, role: 'Menghasilkan energi', tone: 'sun' },
  { id: 'pea', name: 'Penembak Kacang', short: 'Penembak', emoji: '🌱', cost: 100, role: 'Menyerang monster', tone: 'pea' },
  { id: 'wall', name: 'Kacang Pelindung', short: 'Pelindung', emoji: '🥔', cost: 75, role: 'Menahan serangan', tone: 'wall' },
  { id: 'ice', name: 'Bunga Es', short: 'Bunga Es', emoji: '❄️', cost: 125, role: 'Memperlambat monster', tone: 'ice' },
  { id: 'mushroom', name: 'Jamur Ajaib', short: 'Jamur', emoji: '🍄', cost: 150, role: 'Serangan area', tone: 'mushroom' },
];

const initialZombies = [
  { id: 1, row: 0, col: 7, hp: 2, kind: 'normal' },
  { id: 2, row: 2, col: 7, hp: 2, kind: 'normal' },
  { id: 3, row: 4, col: 7, hp: 2, kind: 'helmet' },
];

export default function App() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');
  const [page, setPage] = useState('home');
  const [grade, setGrade] = useState(7);
  const [world, setWorld] = useState(1);
  const [name, setName] = useState('Petualang');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [q, setQ] = useState(0);
  const [pick, setPick] = useState(null);
  const [checked, setChecked] = useState(false);
  const [xp, setXp] = useState(0);
  const [coins, setCoins] = useState(0);
  const [done, setDone] = useState(0);
  const [leaderboardRows, setLeaderboardRows] = useState([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardPeriod, setLeaderboardPeriod] = useState('week');
  const [role, setRole] = useState('student');
  const [className, setClassName] = useState('');
  const [classGrade, setClassGrade] = useState('7');
  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settings, setSettings] = useState({ sound: true, music: true, reminders: true });

  // State untuk mini-game Garden Defense.
  const [sun, setSun] = useState(200);
  const [selectedPlant, setSelectedPlant] = useState('pea');
  const [planted, setPlanted] = useState({});
  const [zombies, setZombies] = useState(initialZombies);
  const [wave, setWave] = useState(1);
  const [lives, setLives] = useState(5);
  const [battleQuestion, setBattleQuestion] = useState(false);
  const [battlePick, setBattlePick] = useState(null);
  const [battleQ, setBattleQ] = useState(0);
  const [battleMessage, setBattleMessage] = useState('Pilih tanaman, lalu tempatkan di petak kebun.');
  const [battleOver, setBattleOver] = useState(false);

  async function loadLeaderboard(period = leaderboardPeriod) {
    if (!db || !session?.user) return;
    setLeaderboardLoading(true);
    const { data, error } = await db.rpc('get_leaderboard', { p_period: period });
    if (error) {
      setLeaderboardRows([]);
      setNotice(`Peringkat belum dapat dimuat: ${error.message}`);
    } else {
      setLeaderboardRows(Array.isArray(data) ? data : []);
    }
    setLeaderboardLoading(false);
  }

  async function awardActivity(activityType, xpDelta, coinDelta) {
    if (!db || !session?.user) {
      setNotice('Silakan masuk dengan Google untuk menyimpan hasil permainan.');
      return false;
    }
    const { data, error } = await db.rpc('record_player_activity', {
      p_activity_type: activityType,
      p_xp_delta: xpDelta,
      p_coin_delta: coinDelta,
    });
    if (error) {
      setNotice(`Progres belum tersimpan: ${error.message}`);
      return false;
    }
    setXp(Number(data?.xp || 0));
    setCoins(Number(data?.coins || 0));
    setDone(Number(data?.lessons_completed || 0) + Number(data?.games_won || 0));
    await loadLeaderboard(leaderboardPeriod);
    return true;
  }

  useEffect(() => {
    if (!ready || !db) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    // Subscribe first so a SIGNED_IN event cannot be missed while the initial
    // session is being restored from the Google OAuth callback.
    const { data: { subscription } } = db.auth.onAuthStateChange((event, current) => {
      if (!mounted) return;

      if (current) {
        if (!isGoogleAccount(current.user)) {
          setSession(null);
          setAuthError('Arabic Quest hanya menerima akun Google. Silakan masuk menggunakan Google.');
          window.setTimeout(() => { void db.auth.signOut(); }, 0);
        } else {
          setSession(current);
          setAuthError('');
          setAuthLoading(false);
        }
      }

      if (event === 'SIGNED_OUT') {
        setSession(null);
        setLeaderboardRows([]);
        setXp(0);
        setCoins(0);
        setDone(0);
        setAuthLoading(false);
      }
    });

    // Restore the session. If Supabase did not consume the OAuth URL hash,
    // recoverAuthSession exchanges the returned access/refresh tokens safely.
    recoverAuthSession().then(async ({ session: current, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message || 'Tidak dapat memeriksa sesi login Google.');
        setSession(null);
        setAuthLoading(false);
        return;
      }

      if (current && !isGoogleAccount(current.user)) {
        setAuthError('Arabic Quest hanya menerima akun Google. Silakan masuk menggunakan Google.');
        setSession(null);
        await db.auth.signOut();
      } else {
        setSession(current || null);
        if (current) setAuthError('');
      }
      setAuthLoading(false);
    }).catch((error) => {
      if (!mounted) return;
      setAuthError(error.message || 'Tidak dapat memulihkan sesi login Google.');
      setSession(null);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user || !db) return;
    let mounted = true;
    async function loadPlayer() {
      const [{ data: profile }, { data: stats }] = await Promise.all([
        db.from('profiles').select('role,display_name,grade').eq('id', session.user.id).maybeSingle(),
        db.from('player_stats').select('xp,coins,lessons_completed,games_won').eq('user_id', session.user.id).maybeSingle(),
      ]);
      if (!mounted) return;
      const metadataName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Petualang';
      setName(profile?.display_name || metadataName);
      setRole(profile?.role || 'student');
      setGrade(Number(profile?.grade || 7));
      setXp(Number(stats?.xp || 0));
      setCoins(Number(stats?.coins || 0));
      setDone(Number(stats?.lessons_completed || 0) + Number(stats?.games_won || 0));
    }
    loadPlayer();
    return () => { mounted = false; };
  }, [session]);

  useEffect(() => {
    if (session?.user) loadLeaderboard(leaderboardPeriod);
  }, [session, leaderboardPeriod]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const activeWorld = worlds[world] || worlds[0];
  const progress = Math.min(100, done * 12);

  function go(next) {
    setPage(next);
    setSidebarOpen(false);
    if (next !== 'materials') setSearch('');
  }

  function startLesson() {
    setQ(0); setPick(null); setChecked(false); go('lesson');
  }

  function resetBattle() {
    setSun(200); setSelectedPlant('pea'); setPlanted({}); setZombies(initialZombies);
    setWave(1); setLives(5); setBattleQuestion(false); setBattlePick(null);
    setBattleQ(0); setBattleMessage('Pilih tanaman, lalu tempatkan di petak kebun.'); setBattleOver(false);
  }

  function startBattle() { resetBattle(); go('game'); }

  async function login() {
    if (!ready || !db) {
      setAuthError('Login belum aktif. Hubungkan URL dan anon key Supabase pada environment website terlebih dahulu.');
      return;
    }
    setAuthError('');
    try { await googleLogin(); } catch (error) { setAuthError(error.message || 'Login Google gagal.'); }
  }

  async function joinClass() {
    if (!db || !session?.user) { setNotice('Login diperlukan untuk bergabung ke kelas.'); return; }
    const { data, error } = await db.rpc('join_class_by_code', { p_code: code });
    setNotice(error?.message || data?.message || 'Berhasil bergabung!');
  }

  async function createClass() {
    if (!db || !session?.user) { setNotice('Login diperlukan untuk membuat kelas.'); return; }
    const { data, error } = await db.rpc('create_class', { p_name: className, p_grade: Number(classGrade) });
    setNotice(error?.message || `Kelas dibuat. Kode: ${data.join_code}`);
  }

  async function saveProfile() {
    if (!db || !session?.user) return;
    const cleanName = name.trim();
    if (!cleanName) { setNotice('Nama pemain tidak boleh kosong.'); return; }
    const { error } = await db.from('profiles').update({ display_name: cleanName, grade }).eq('id', session.user.id);
    setNotice(error ? `Profil belum tersimpan: ${error.message}` : 'Profil berhasil diperbarui.');
  }

  async function finishLesson() {
    const saved = await awardActivity('lesson_completed', 20, 10);
    if (saved) go('result');
  }

  function placePlant(row, col) {
    if (battleOver || battleQuestion) return;
    const key = `${row}-${col}`;
    if (planted[key]) { setNotice('Petak ini sudah ditempati tanaman.'); return; }
    const plant = plants.find((item) => item.id === selectedPlant);
    if (!plant || sun < plant.cost) { setNotice('Energi matahari belum cukup.'); return; }
    setPlanted((current) => ({ ...current, [key]: plant.id }));
    setSun((value) => value - plant.cost);
    setBattleMessage(`${plant.name} berhasil ditanam.`);
  }

  async function resolveBattle() {
    const nextZombies = zombies.map((zombie) => {
      const rowPlants = Object.entries(planted).filter(([key]) => Number(key.split('-')[0]) === zombie.row && Number(key.split('-')[1]) < zombie.col).map(([, id]) => id);
      const damage = rowPlants.reduce((total, id) => total + (id === 'pea' || id === 'ice' || id === 'mushroom' ? 1 : 0), 0);
      const hp = zombie.hp - damage;
      if (hp <= 0) return null;
      const shield = Object.entries(planted).some(([key, id]) => id === 'wall' && Number(key.split('-')[0]) === zombie.row && Number(key.split('-')[1]) === zombie.col - 1);
      const frozen = rowPlants.includes('ice');
      return { ...zombie, hp, col: shield || frozen ? zombie.col : zombie.col - 1 };
    }).filter(Boolean);

    const escaped = nextZombies.filter((zombie) => zombie.col <= 0);
    const survivors = nextZombies.filter((zombie) => zombie.col > 0);
    const nextLives = Math.max(0, lives - escaped.length);
    const sunflowerBonus = Object.values(planted).filter((id) => id === 'sun').length * 15;
    setLives(nextLives);
    if (sunflowerBonus) setSun((value) => value + sunflowerBonus);
    const nextWave = wave + 1;

    if (nextLives <= 0) {
      setBattleOver(true); setBattleMessage('Kebunmu diserang! Coba atur strategi tanaman lagi.'); return;
    }
    if (wave >= 5 && survivors.length === 0) {
      const saved = await awardActivity('game_won', 50, 30);
      setBattleOver(true);
      setBattleMessage(saved ? 'Kebun berhasil dipertahankan! Hadiah tersimpan ke akunmu.' : 'Kebun berhasil dipertahankan, tetapi hadiah belum tersimpan. Coba lagi setelah koneksi pulih.');
      return;
    }
    if (survivors.length === 0) {
      const nextEnemies = [0, 2, 4].map((row, index) => ({ id: nextWave * 10 + index, row, col: 7, hp: nextWave > 3 ? 3 : 2, kind: nextWave > 3 && index === 1 ? 'helmet' : 'normal' }));
      setZombies(nextEnemies);
      setSun((value) => value + 35);
      setBattleMessage(`Gelombang ${wave} berhasil dilewati! +35 energi dan bonus dari Bunga Matahari.`);
    } else {
      setZombies(survivors);
      setBattleMessage(escaped.length ? `Ada ${escaped.length} monster mencapai rumah!` : 'Tanaman menyerang dan monster bergerak mendekat.');
    }
    setWave(nextWave);
  }

  function runBattleRound() {
    if (battleOver) return;
    setBattleQ((wave - 1) % sample.questions.length);
    setBattlePick(null);
    setBattleQuestion(true);
  }

  function submitBattleAnswer() {
    if (battlePick === null) return;
    const correct = battlePick === sample.questions[battleQ][2];
    if (correct) setSun((value) => value + 50);
    setBattleQuestion(false);
    setBattleMessage(correct ? 'Jawaban benar! +50 energi matahari.' : 'Belum tepat. Tetap lanjutkan pertahananmu!');
    resolveBattle();
  }

  if (authLoading) {
    return <div className="login-screen"><div className="login-card auth-state-card"><div className="brand-mark"><span>🌱</span><b>Arabic Quest</b></div><div className="auth-spinner"/><h1>Memeriksa akun...</h1><p>Mohon tunggu sebentar, kami sedang memeriksa sesi login Google kamu.</p></div></div>;
  }

  if (!ready || !db || !session) {
    const needsSetup = !ready || !db;
    return <div className="login-screen"><div className="login-card"><div className="brand-mark"><span>🌱</span><b>Arabic Quest</b></div><div className="login-illustration"><img src="/assets/garden-hero.webp" alt="Pahlawan tanaman Arabic Quest" /></div><span className="eyebrow">GARDEN DEFENSE · BELAJAR BAHASA ARAB</span><h1>{needsSetup ? 'Sambungkan akun terlebih dahulu' : 'Belajar Bahasa Arab jadi petualangan!'}</h1><p>{needsSetup ? 'Website belum terhubung ke Supabase. Login Google belum dapat digunakan sampai konfigurasi project dipasang.' : 'Masuk menggunakan akun Google untuk menyimpan progres, mengumpulkan tanaman, dan bermain bersama teman.'}</p>{authError && <div className="auth-error" role="alert">{authError}</div>}{needsSetup ? <button className="button-primary" disabled>Login Google belum aktif</button> : <button className="button-primary google-login-button" onClick={login}><span className="google-g">G</span> Masuk dengan Google <ChevronRight size={18} /></button>}<small className="login-privacy-note">Dashboard dan peringkat hanya dapat dibuka setelah login.</small></div></div>;
  }

  const pageTitle = {
    home: 'Beranda', materials: 'Materi Pembelajaran', game: 'Garden Defense', challenges: 'Tantangan Harian',
    leaderboard: 'Peringkat', collection: 'Koleksi Tanaman', inventory: 'Inventaris', map: 'Peta Petualangan',
    world: activeWorld[1], lesson: 'Ruang Belajar', result: 'Hasil Belajar', progress: 'Progres Belajar',
    teacher: 'Dashboard Guru', join: 'Gabung Kelas', profile: 'Profil Saya', settings: 'Pengaturan',
  }[page] || 'Arabic Quest';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <button className="brand" onClick={() => go('home')} aria-label="Arabic Quest beranda">
          <span className="brand-icon">🌱</span><span className="brand-name">Arabic<span>Quest</span><small>GARDEN DEFENSE</small></span>
        </button>
        <div className="side-label">MENU UTAMA</div>
        <nav className="side-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id || (item.id === 'materials' && ['lesson', 'world'].includes(page)) || (item.id === 'map' && page === 'map');
            return <button key={item.id} className={`nav-link ${active ? 'active' : ''}`} onClick={() => go(item.id)}><Icon size={19} /><span>{item.label}</span>{active && <i />}</button>;
          })}
        </nav>
        <div className="side-label side-label-lower">AKUN & BANTUAN</div>
        <nav className="side-nav secondary-nav">
          <button className={`nav-link ${page === 'progress' ? 'active' : ''}`} onClick={() => go('progress')}><BarChart3 size={19}/><span>Progres</span></button>
          <button className="nav-link" onClick={() => go('join')}><Users size={19}/><span>Gabung Kelas</span></button>
          {(role === 'teacher' || role === 'admin') && <button className="nav-link" onClick={() => go('teacher')}><ShieldCheck size={19}/><span>Guru / Admin</span></button>}
          <button className={`nav-link ${page === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}><Settings size={19}/><span>Pengaturan</span></button>
        </nav>
        <div className="plus-card"><div className="plus-icon"><Crown size={20}/></div><b>Arabic Quest Plus</b><p>Buka dunia, tanaman spesial, dan tantangan eksklusif.</p><button onClick={() => setNotice('Fitur Arabic Quest Plus akan segera tersedia.')}>Pelajari Plus</button></div>
        <button className="sidebar-profile" onClick={() => go('profile')}><span className="avatar">🧑🏻</span><span><b>{name}</b><small>Level {Math.max(1, Math.floor(xp / 100) + 1)}</small></span><Settings size={17}/></button>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setSidebarOpen((value) => !value)} aria-label="Buka menu"><Menu size={21}/></button>
          <div className="search-box"><Search size={18}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari materi, game, atau tantangan..." onKeyDown={(event) => { if (event.key === 'Enter') go('materials'); }}/>{search && <button onClick={() => setSearch('')}><X size={15}/></button>}</div>
          <div className="top-actions"><div className="currency-pill"><span className="coin-icon"><Coins size={17}/></span><b>{coins.toLocaleString('id-ID')}</b><button onClick={() => setNotice('Koin diperoleh dengan menyelesaikan misi.')}>+</button></div><div className="currency-pill gem-pill"><span className="gem-icon"><Gem size={17}/></span><b>40</b><button onClick={() => setNotice('Permata akan tersedia pada toko hadiah.')}>+</button></div><button className="icon-button notification" onClick={() => setNotice('Belum ada notifikasi baru.')}><Bell size={19}/><i/></button><button className="top-avatar" onClick={() => go('profile')}>🧑🏻</button></div>
        </header>

        <div className="page-layout">
          <main className="primary-column">
            {page === 'home' && <Dashboard name={name} xp={xp} coins={coins} done={done} progress={progress} world={activeWorld} onGo={go} onStart={startBattle} onLesson={startLesson} onWorld={(index) => { setWorld(index); go('world'); }} />}
            {page === 'materials' && <Materials search={search} onLesson={startLesson} onWorld={(index) => { setWorld(index); go('world'); }} />}
            {page === 'map' && <WorldMap onWorld={(index) => { setWorld(index); go('world'); }} />}
            {page === 'world' && <WorldDetail world={activeWorld} grade={grade} setGrade={setGrade} onBack={() => go('map')} onStart={startLesson} onGame={startBattle} />}
            {page === 'lesson' && <Lesson q={q} setQ={setQ} pick={pick} setPick={setPick} checked={checked} setChecked={setChecked} onBack={() => go('materials')} onFinish={finishLesson} />}
            {page === 'game' && <BattleGame sun={sun} selectedPlant={selectedPlant} setSelectedPlant={setSelectedPlant} planted={planted} zombies={zombies} wave={wave} lives={lives} battleMessage={battleMessage} battleQuestion={battleQuestion} battlePick={battlePick} setBattlePick={setBattlePick} battleQ={battleQ} battleOver={battleOver} onPlant={placePlant} onRound={runBattleRound} onAnswer={submitBattleAnswer} onReset={resetBattle} onHome={() => go('home')} />}
            {page === 'result' && <Result onHome={() => go('home')} onAgain={startLesson} />}
            {page === 'progress' && <ProgressPage xp={xp} coins={coins} done={done} progress={progress} onGo={go} />}
            {page === 'challenges' && <Challenges onGame={startBattle} onLesson={startLesson} />}
            {page === 'leaderboard' && <Leaderboard rows={leaderboardRows} loading={leaderboardLoading} period={leaderboardPeriod} setPeriod={setLeaderboardPeriod} currentUserId={session?.user?.id} />}
            {page === 'collection' && <Collection />}
            {page === 'inventory' && <Inventory coins={coins} sun={sun} />}
            {page === 'settings' && <SettingsPage settings={settings} setSettings={setSettings} />}
            {page === 'teacher' && <Teacher role={role} className={className} setClassName={setClassName} classGrade={classGrade} setClassGrade={setClassGrade} onCreate={createClass} />}
            {page === 'join' && <JoinClass code={code} setCode={setCode} onJoin={joinClass} />}
            {page === 'profile' && <Profile name={name} setName={setName} grade={grade} setGrade={setGrade} session={session} onNotice={setNotice} onSave={saveProfile} />}
          </main>

          <aside className="right-rail">
            <ProgressCard progress={progress} xp={xp} done={done} />
            <MiniLeaderboard rows={leaderboardRows} loading={leaderboardLoading} period={leaderboardPeriod} currentUserId={session?.user?.id} onOpen={() => go('leaderboard')} />
            <DailyMissions onGame={startBattle} onLesson={startLesson}/>
            <div className="rail-gift"><div className="gift-art">🎁</div><div><b>Hadiah petualangan</b><p>Selesaikan misi untuk membuka hadiah dan tanaman baru.</p><button onClick={() => go('challenges')}>Lihat misi <ChevronRight size={14}/></button></div></div>
          </aside>
        </div>
        <footer className="app-footer"><b>Arabic Quest</b><span>Belajar Bahasa Arab melalui petualangan.</span><small>Materi contoh masih berstatus draf dan perlu diverifikasi guru.</small></footer>
      </div>
      {notice && <button className="toast" onClick={() => setNotice('')}>{notice}<X size={15}/></button>}
    </div>
  );
}

function Dashboard({ name, xp, coins, done, progress, world, onGo, onStart, onLesson, onWorld }) {
  return <>
    <section className="welcome-banner">
      <div className="welcome-copy"><span className="eyebrow">PETUALANGAN BELAJAR BAHASA ARAB</span><h1>Selamat datang,<br/><em>{name}!</em> 👋</h1><p>Satu langkah lebih dekat untuk menguasai Bahasa Arab. Yuk lanjutkan petualanganmu!</p><button className="button-primary" onClick={onStart}><Play size={16} fill="currentColor"/> Mulai Petualangan <ChevronRight size={17}/></button></div>
      <div className="banner-tag"><span>🌍</span> Garden Defense <ChevronRight size={14}/></div>
    </section>

    <section className="section-block continue-section"><div className="section-heading"><h2><BookOpen size={19}/> Lanjutkan Belajar</h2><button onClick={onGo.bind(null, 'materials')}>Lihat semua <ChevronRight size={15}/></button></div><div className="continue-card"><div className="continue-thumb"><span>{world[3]}</span><small>WORLD</small></div><div className="continue-info"><b>{world[1]}: {world[2]}</b><p>Materi pembelajaran · Kelas 7</p><div className="progress-line"><i style={{width:`${progress}%`}}/></div><small>{progress}% selesai</small></div><button className="button-primary compact" onClick={onLesson}><Play size={14} fill="currentColor"/> Mulai</button></div></section>

    <section className="section-block"><div className="section-heading"><h2><Zap size={19}/> Kembangkan Kemampuan</h2><button onClick={() => onGo('materials')}>Lihat semua <ChevronRight size={15}/></button></div><div className="skill-grid"><SkillCard icon={<Headphones/>} title="Istima’" sub="Menyimak" tone="violet" onClick={onLesson}/><SkillCard icon={<Mic/>} title="Kalam" sub="Berbicara" tone="coral" onClick={onLesson}/><SkillCard icon={<BookMarked/>} title="Mufradat" sub="Kosakata" tone="green" onClick={onLesson}/><SkillCard icon={<Pencil/>} title="Kitabah" sub="Menulis" tone="orange" onClick={onLesson}/></div></section>

    <section className="section-block worlds-home"><div className="section-heading"><h2><Map size={19}/> Dunia Petualangan</h2><button onClick={() => onGo('map')}>Lihat semua <ChevronRight size={15}/></button></div><div className="world-strip">{worlds.slice(0,5).map((item, index) => <button className={`world-tile world-tone-${index}`} key={item[0]} onClick={() => onWorld(index)}><div className="world-tile-art"><span>{item[3]}</span><i>{index === 0 ? '✓' : <ChevronRight size={13}/>}</i></div><b>Dunia {index + 1}</b><small>{item[1]}</small></button>)}</div></section>
  </>;
}

function SkillCard({ icon, title, sub, tone, onClick }) { return <button className={`skill-card ${tone}`} onClick={onClick}><span>{icon}</span><b>{title}</b><small>{sub}</small><ChevronRight size={15}/></button>; }

function ProgressCard({ progress, xp, done }) {
  return <section className="rail-card progress-rail"><div className="rail-heading"><h3><BarChart3 size={16}/> Progres Belajar</h3><span className="muted-tag">Hari ini</span></div><div className="progress-summary"><div className="progress-ring" style={{'--progress': `${progress}%`}}><div><Sprout size={21}/><b>{progress}%</b></div></div><div className="progress-copy"><b>Level {Math.max(1, Math.floor(xp / 100) + 1)}</b><small>{xp} XP terkumpul</small><div className="progress-line"><i style={{width:`${progress}%`}}/></div><small>{done} misi selesai</small></div></div><div className="week-dots">{['S','S','R','K','J','S','M'].map((d, i) => <span className={i < Math.min(done, 4) ? 'done' : ''} key={i}>{i < Math.min(done,4) ? '✓' : d}</span>)}</div></section>;
}

function MiniLeaderboard({ rows, loading, period, currentUserId, onOpen }) {
  const topThree = rows.slice(0, 3).map((row, index) => ({ ...row, rank: index + 1 }));
  const ownIndex = rows.findIndex((row) => row.player_id === currentUserId);
  if (ownIndex >= 3) topThree.push({ ...rows[ownIndex], rank: ownIndex + 1 });
  return <section className="rail-card"><div className="rail-heading"><h3><Trophy size={16}/> Peringkat Teman</h3><button className="text-link" onClick={onOpen}>{period === 'all' ? 'Semua waktu' : 'Minggu ini'}</button></div>
    {loading ? <div className="leaderboard-empty">Memuat peringkat...</div> : topThree.length ? <div className="leader-mini">{topThree.map((row) => <div className={`leader-row ${row.player_id === currentUserId ? 'you' : ''}`} key={row.player_id}><span className={`rank-number rank-${row.rank}`}>{row.rank}</span><span className="leader-avatar">{row.display_name?.slice(0, 1)?.toUpperCase() || '👤'}</span><span className="leader-name"><b>{row.display_name}{row.player_id === currentUserId ? ' (Kamu)' : ''}</b><small>Level {row.player_level}</small></span><strong><Star size={13} fill="currentColor"/> {Number(row.xp || 0).toLocaleString('id-ID')}</strong></div>)}</div> : <div className="leaderboard-empty">Belum ada pemain terdaftar. Ajak teman login dengan Google untuk mulai membuat peringkat.</div>}
  </section>;
}

function DailyMissions({ onGame, onLesson }) {
  return <section className="rail-card daily-rail"><div className="rail-heading"><h3><CalendarDays size={16}/> Misi Harian</h3><span className="muted-tag">0/3</span></div><button className="daily-task" onClick={onGame}><span className="task-check"/><span><b>Mainkan 1 level</b><small>Hadiah 100 koin</small></span><Coins size={16}/></button><button className="daily-task" onClick={onLesson}><span className="task-check"/><span><b>Jawab 5 soal</b><small>Hadiah 50 XP</small></span><Star size={16}/></button><button className="daily-task" onClick={onLesson}><span className="task-check"/><span><b>Pelajari 1 materi</b><small>Hadiah 50 XP</small></span><BookOpen size={16}/></button></section>;
}

function Materials({ search, onLesson, onWorld }) {
  return <><PageHeading eyebrow="BELAJAR BAHASA ARAB" title="Materi Pembelajaran" description="Pilih keterampilan dan pelajari Bahasa Arab melalui cerita, kosakata, dan latihan interaktif."/><div className="material-feature"><div><span className="eyebrow">MATERI PILIHAN</span><h2>رحلة إلى المكتبة</h2><p>Perjalanan ke perpustakaan · Membaca teks sederhana dan memahami kosakata.</p><button className="button-primary" onClick={onLesson}>Lanjutkan belajar <ChevronRight size={16}/></button></div><div className="material-feature-art">📚</div></div><div className="section-heading page-section-heading"><h2>Jelajahi keterampilan</h2><span className="muted-tag">4 kategori</span></div><div className="material-grid"><MaterialCard icon={<Headphones/>} title="Istima’" text="Latihan menyimak percakapan dan instruksi." tone="violet" onClick={onLesson}/><MaterialCard icon={<BookOpen/>} title="Qira’ah" text="Membaca teks dan memahami isi bacaan." tone="blue" onClick={onLesson}/><MaterialCard icon={<Mic/>} title="Kalam" text="Berlatih berbicara melalui dialog." tone="coral" onClick={onLesson}/><MaterialCard icon={<Pencil/>} title="Kitabah" text="Menyusun kata dan kalimat sederhana." tone="orange" onClick={onLesson}/></div><div className="section-heading page-section-heading"><h2>Dunia berdasarkan materi</h2></div><div className="list-cards">{worlds.filter((item) => !search || `${item[1]} ${item[2]}`.toLowerCase().includes(search.toLowerCase())).map((item, index) => <button className="list-card" key={item[0]} onClick={() => onWorld(worlds.indexOf(item))}><span className="list-card-icon">{item[3]}</span><span><b>{item[1]} — {item[2]}</b><small>{item[5]}</small></span><ChevronRight size={17}/></button>)}</div></>;
}
function MaterialCard({ icon, title, text, tone, onClick }) { return <button className={`material-card ${tone}`} onClick={onClick}><span>{icon}</span><b>{title}</b><small>{text}</small><i>Mulai belajar <ChevronRight size={14}/></i></button>; }

function WorldMap({ onWorld }) {
  return <><PageHeading eyebrow="JELAJAHI DUNIA" title="Peta Petualangan" description="Setiap dunia membawamu ke tantangan Bahasa Arab yang berbeda."/><div className="map-intro"><div><b>Perjalananmu dimulai di sini!</b><p>Selesaikan level untuk membuka dunia berikutnya.</p></div><span>🗺️</span></div><div className="map-world-grid">{worlds.map((item, index) => <button className={`map-world-card world-tone-${index % 5}`} key={item[0]} onClick={() => onWorld(index)}><div className="map-world-art"><span>{item[3]}</span><small>JELAJAHI</small></div><div className="map-world-content"><small>DUNIA {index + 1}</small><b>{item[1]}</b><span>{item[2]}</span><p>{item[5]}</p><div className="mini-progress"><i style={{width: index === 0 ? '35%' : index === 1 ? '15%' : '0%'}}/></div><em>{index < 2 ? 'Jelajahi dunia' : 'Lihat misi'} <ChevronRight size={14}/></em></div></button>)}</div></>;
}

function WorldDetail({ world, grade, setGrade, onBack, onStart, onGame }) {
  return <><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Kembali ke peta</button><div className="world-detail-banner"><div><span className="eyebrow">DUNIA PEMBELAJARAN</span><h1>{world[1]}</h1><h3>{world[2]}</h3><p>{world[5]}</p></div><span className="world-detail-emoji">{world[3]}</span></div><div className="world-controls"><div><h2>Pilih level</h2><p>Selesaikan tantangan secara berurutan.</p></div><label>Kelas <select value={grade} onChange={(event) => setGrade(Number(event.target.value))}>{[7,8,9,10,11,12].map((n) => <option key={n}>{n}</option>)}</select></label></div><div className="level-grid">{Array.from({length:10}, (_, index) => <button className={`level-card ${index === 0 ? 'available' : 'locked'}`} key={index} disabled={index !== 0} onClick={onStart}><span>{index === 0 ? <Play size={20} fill="currentColor"/> : <Lock size={18}/>}</span><b>{index + 1}</b><small>{index === 0 ? 'Mulai' : 'Terkunci'}</small><div className="stars">{index === 0 ? '★☆☆' : '☆☆☆'}</div></button>)}</div><div className="world-battle-cta"><div><b>Ingin belajar sambil bermain?</b><p>Lindungi kebun dari monster dengan strategi tanaman dan soal Bahasa Arab.</p></div><button className="button-primary" onClick={onGame}><Gamepad2 size={16}/> Main Garden Defense</button></div></>;
}

function Lesson({ q, setQ, pick, setPick, checked, setChecked, onBack, onFinish }) {
  const current = sample.questions[q];
  return <><button className="back-link" onClick={onBack}><ArrowLeft size={16}/> Kembali ke materi</button><PageHeading eyebrow="MATERI CONTOH · DRAF" title={sample.title} description="Baca cerita, pahami kosakata, lalu jawab pertanyaan untuk menguji pemahamanmu."/><div className="lesson-layout"><div className="lesson-main"><article className="lesson-story"><div className="lesson-story-icon">📖</div><div><b>Cerita pembuka</b><p>{sample.story}</p></div></article><div className="arabic-reading" dir="rtl">{sample.text}</div><div className="section-heading page-section-heading"><h2>Kosakata dalam konteks</h2><span className="muted-tag">3 kosakata</span></div><div className="vocab-list">{sample.vocab.map((item) => <div className="vocab-row" key={item[0]}><b dir="rtl">{item[0]}</b><span>{item[1]}</span><small>{item[2]}</small><button onClick={() => {}} aria-label="Putar audio"><Volume2 size={17}/></button></div>)}</div></div><aside className="lesson-quiz"><span className="eyebrow">LATIHAN PEMAHAMAN</span><div className="quiz-count">SOAL {q + 1} / {sample.questions.length}</div><div className="quiz-progress"><i style={{width:`${((q + 1) / sample.questions.length) * 100}%`}}/></div><h3>{current[0]}</h3><div className="answer-list">{current[1].map((option, index) => <button key={option} disabled={checked} className={`answer-option ${pick === index ? 'selected' : ''} ${checked && index === current[2] ? 'correct' : ''}`} onClick={() => setPick(index)}><span>{String.fromCharCode(65 + index)}</span>{option}{checked && index === current[2] && <CheckCircle size={16}/>}</button>)}</div>{checked && <div className="answer-feedback"><b>{pick === current[2] ? 'Jawaban tepat!' : 'Belum tepat.'}</b><p>{current[3]}</p></div>}<button className="button-primary full-width" disabled={pick === null && !checked} onClick={() => { if (!checked) setChecked(true); else if (q < sample.questions.length - 1) { setQ(q + 1); setPick(null); setChecked(false); } else onFinish(); }}>{checked ? (q === sample.questions.length - 1 ? 'Selesaikan materi' : 'Soal berikutnya') : 'Periksa jawaban'} <ChevronRight size={16}/></button></aside></div></>;
}

function BattleGame({ sun, selectedPlant, setSelectedPlant, planted, zombies, wave, lives, battleMessage, battleQuestion, battlePick, setBattlePick, battleQ, battleOver, onPlant, onRound, onAnswer, onReset, onHome }) {
  const selected = plants.find((plant) => plant.id === selectedPlant);
  return <><div className="battle-heading"><div><span className="eyebrow">MODE PERMAINAN · GARDEN DEFENSE</span><h1>Pertahankan Kebunmu!</h1><p>Tanam para pahlawan dan jawab soal Bahasa Arab untuk memperoleh energi.</p></div><button className="button-soft" onClick={onHome}><Home size={16}/> Beranda</button></div><div className="battle-status"><span><Heart size={17} fill="currentColor"/> {lives} Nyawa</span><span><Sun size={18} fill="currentColor"/> {sun} Energi</span><span><Target size={17}/> Gelombang {Math.min(wave,5)}/5</span><span><Star size={17} fill="currentColor"/> {Object.keys(planted).length} Tanaman</span></div><div className="battle-scene"><div className="battle-scene-top"><b>🌿 Kebun Bahasa Arab</b><span>{battleMessage}</span></div><div className="battle-board">{Array.from({length:5}, (_, row) => <div className="battle-row" key={row}>{Array.from({length:8}, (_, col) => { const key = `${row}-${col}`; const plantId = planted[key]; const plant = plants.find((item) => item.id === plantId); const zombie = zombies.find((item) => item.row === row && item.col === col); return <button key={key} className={`battle-cell ${plant ? `planted ${plant.tone}` : ''}`} onClick={() => onPlant(row,col)} aria-label={`Petak ${row + 1}, ${col + 1}`}>{plant && <span className="battle-plant">{plant.emoji}</span>}{zombie && <span className="battle-zombie">{zombie.kind === 'helmet' ? '🧟‍♂️' : '🧟'}<small>{'♥'.repeat(zombie.hp)}</small></span>}{!plant && !zombie && <i/>}</button>; })}</div>)}</div><div className="battle-scene-bottom"><span>🏡 Rumah kebun</span><span>Monster datang dari kanan ←</span></div></div><div className="plant-shop"><div className="shop-heading"><div><h2>Pilih tanaman</h2><p>Setiap tanaman memiliki kemampuan berbeda.</p></div><span className="muted-tag">Energi: {sun}</span></div><div className="plant-cards">{plants.map((plant) => <button key={plant.id} className={`plant-card ${plant.id === selectedPlant ? 'selected' : ''} ${sun < plant.cost ? 'unavailable' : ''}`} onClick={() => setSelectedPlant(plant.id)}><span className={`plant-card-art ${plant.tone}`}>{plant.emoji}</span><b>{plant.short}</b><small><Sun size={12}/> {plant.cost}</small></button>)}</div><div className="battle-actions"><p><b>{selected?.name}:</b> {selected?.role}</p><button className="button-primary" disabled={battleOver || battleQuestion} onClick={onRound}><Zap size={16}/> Jalankan gelombang</button><button className="button-soft" onClick={onReset}><RefreshCw size={15}/> Ulangi</button></div></div>{battleQuestion && <div className="battle-question-card"><div className="question-mascot">🌻</div><div className="battle-question-content"><span className="eyebrow">BONUS KUIS · JAWAB UNTUK ENERGI TAMBAHAN</span><h3>{sample.questions[battleQ][0]}</h3><div className="battle-answer-grid">{sample.questions[battleQ][1].map((option, index) => <button key={option} className={battlePick === index ? 'selected' : ''} onClick={() => setBattlePick(index)}>{String.fromCharCode(65 + index)}. {option}</button>)}</div><button className="button-primary" disabled={battlePick === null} onClick={onAnswer}>Kirim jawaban <ChevronRight size={16}/></button></div></div>}{battleOver && <div className="battle-end-card"><span>{lives > 0 ? '🏆' : '🌱'}</span><div><b>{lives > 0 ? 'Kebun berhasil dipertahankan!' : 'Coba strategi yang berbeda!'}</b><p>{lives > 0 ? battleMessage : 'Tempatkan tanaman dengan lebih strategis lalu coba lagi.'}</p></div><button className="button-primary" onClick={onReset}>{lives > 0 ? 'Main lagi' : 'Coba ulang'} <RefreshCw size={15}/></button></div>}</>;
}

function Result({ onHome, onAgain }) { return <div className="result-page"><div className="result-art">🏆</div><span className="eyebrow">PETUALANGAN SELESAI</span><h1>Kerja bagus!</h1><p>Kamu menyelesaikan satu sesi belajar Bahasa Arab.</p><div className="result-rewards"><div><Star size={20} fill="currentColor"/><b>+20 XP</b><small>Pengalaman</small></div><div><Coins size={20}/><b>+10</b><small>Koin</small></div><div><CheckCircle size={20}/><b>3/3</b><small>Soal contoh</small></div></div><div className="result-actions"><button className="button-primary" onClick={onAgain}><RefreshCw size={16}/> Belajar lagi</button><button className="button-soft" onClick={onHome}><Home size={16}/> Kembali ke beranda</button></div></div>; }

function ProgressPage({ xp, coins, done, progress, onGo }) { return <><PageHeading eyebrow="RINGKASAN PERKEMBANGAN" title="Progres Belajar" description="Pantau perkembangan petualangan dan kebiasaan belajarmu."/><div className="progress-overview"><div className="big-progress-ring" style={{'--progress':`${progress}%`}}><div><Sprout size={28}/><b>{progress}%</b><small>Progres</small></div></div><div><span className="eyebrow">LEVEL PEMAIN</span><h2>Level {Math.max(1,Math.floor(xp/100)+1)}</h2><p>{xp} XP terkumpul · {100 - (xp % 100)} XP menuju level berikutnya.</p><div className="progress-line wide"><i style={{width:`${xp % 100}%`}}/></div></div></div><div className="stats-grid"><StatCard icon={<Sparkles/>} label="Total XP" value={xp}/><StatCard icon={<Coins/>} label="Koin" value={coins}/><StatCard icon={<Trophy/>} label="Misi selesai" value={done}/></div><div className="section-heading page-section-heading"><h2>Aktivitas belajar</h2></div><div className="empty-state"><BarChart3 size={34}/><b>Perjalananmu baru dimulai</b><p>Selesaikan materi dan permainan untuk mengisi riwayat progres.</p><button className="button-primary" onClick={() => onGo('map')}>Jelajahi dunia <ChevronRight size={16}/></button></div></>; }
function StatCard({icon,label,value}) { return <div className="stat-card"><span>{icon}</span><small>{label}</small><b>{value}</b></div>; }

function Challenges({ onGame, onLesson }) { return <><PageHeading eyebrow="MISI DAN HADIAH" title="Tantangan Harian" description="Selesaikan aktivitas singkat untuk mengumpulkan XP dan koin."/><div className="challenge-banner"><span>🎁</span><div><b>Tantangan hari ini</b><p>3 misi tersedia. Selesaikan semuanya untuk mendapatkan bonus.</p></div><strong>0/3</strong></div><div className="challenge-list"><Challenge icon="🎮" title="Penjaga Kebun" text="Mainkan satu ronde Garden Defense." reward="+100 koin" onClick={onGame}/><Challenge icon="📖" title="Pemburu Kosakata" text="Pelajari satu materi Bahasa Arab." reward="+50 XP" onClick={onLesson}/><Challenge icon="⭐" title="Jawaban Tepat" text="Jawab lima pertanyaan latihan." reward="+50 XP" onClick={onLesson}/></div></>; }
function Challenge({icon,title,text,reward,onClick}) { return <div className="challenge-row"><span className="challenge-icon">{icon}</span><div><b>{title}</b><p>{text}</p><small>{reward}</small></div><button className="button-soft" onClick={onClick}>Mulai <ChevronRight size={14}/></button></div>; }

function Leaderboard({ rows, loading, period, setPeriod, currentUserId }) {
  return <><PageHeading eyebrow="KOMPETISI SEHAT" title="Peringkat Teman" description="Peringkat ini diambil dari akun Google yang sudah terdaftar dan XP yang benar-benar diperoleh pemain."/>
    <div className="leaderboard-toolbar"><span>Urutkan berdasarkan XP</span><div><button className={period === 'week' ? 'selected' : ''} onClick={() => setPeriod('week')}>Minggu ini</button><button className={period === 'all' ? 'selected' : ''} onClick={() => setPeriod('all')}>Semua waktu</button></div></div>
    <div className="leaderboard-card">{loading ? <div className="leaderboard-empty">Memuat peringkat pemain...</div> : rows.length ? rows.map((row,index)=><div className={`leaderboard-full-row ${row.player_id === currentUserId ? 'you' : ''}`} key={row.player_id}><b className={`podium podium-${index+1}`}>{index+1}</b><span className="leader-avatar large">{row.display_name?.slice(0, 1)?.toUpperCase() || '👤'}</span><div><b>{row.display_name}{row.player_id === currentUserId ? ' (Kamu)' : ''}</b><small>Level {row.player_level}</small></div><strong><Star size={15} fill="currentColor"/>{Number(row.xp || 0).toLocaleString('id-ID')} XP</strong></div>) : <div className="leaderboard-empty">Belum ada data peringkat. Selesaikan materi atau permainan untuk memperoleh XP.</div>}</div>
    <p className="leaderboard-footnote">Hanya akun Google yang berhasil masuk ke Arabic Quest yang ditampilkan. Skor diperbarui setelah aktivitas belajar tersimpan.</p>
  </>;
}

function Collection() { return <><PageHeading eyebrow="TANAMAN PAHLAWAN" title="Koleksi Tanaman" description="Kenali kemampuan setiap tanaman dan kumpulkan pahlawan kebunmu."/><div className="collection-grid">{plants.map((plant,index)=><div className="collection-card" key={plant.id}><div className={`collection-art ${plant.tone}`}>{plant.emoji}</div><div><b>{plant.name}</b><p>{plant.role}</p><span className="collection-level">{index===0||index===1?'Terbuka':'Belum terbuka'}</span></div><div className="collection-stars">{index<2?'★★☆':'☆☆☆'}</div></div>)}</div><div className="collection-note"><Leaf size={19}/><span>Tanaman dapat dipilih dan digunakan saat bermain Garden Defense.</span></div></>; }

function Inventory({ coins, sun }) { return <><PageHeading eyebrow="BARANG MILIK PEMAIN" title="Inventaris" description="Lihat energi, koin, dan perlengkapan yang tersedia dalam petualanganmu."/><div className="inventory-summary"><div><span>🪙</span><small>Koin</small><b>{coins}</b></div><div><span>☀️</span><small>Energi matahari</small><b>{sun}</b></div><div><span>💎</span><small>Permata</small><b>40</b></div></div><div className="section-heading page-section-heading"><h2>Perlengkapan</h2></div><div className="inventory-list"><div><span>🎁</span><b>Paket hadiah harian</b><small>Hadiah khusus setelah misi harian.</small><em>Segera hadir</em></div><div><span>🧪</span><b>Ramuan penguat</b><small>Item bantuan untuk permainan.</small><em>Segera hadir</em></div><div><span>🌟</span><b>Bintang pencapaian</b><small>Kumpulkan bintang dari level.</small><em>0 terkumpul</em></div></div></>; }

function SettingsPage({ settings, setSettings }) { const rows = [{id:'sound',title:'Efek suara',text:'Suara saat tombol dan permainan digunakan.'},{id:'music',title:'Musik permainan',text:'Musik latar saat menjelajahi kebun.'},{id:'reminders',title:'Pengingat belajar',text:'Pengingat untuk menyelesaikan misi harian.'}]; return <><PageHeading eyebrow="PREFERENSI APLIKASI" title="Pengaturan" description="Atur pengalaman belajar sesuai kebutuhanmu."/><div className="settings-card">{rows.map((row)=><div className="setting-row" key={row.id}><div><b>{row.title}</b><p>{row.text}</p></div><button className={`toggle ${settings[row.id]?'on':''}`} onClick={() => setSettings((current)=>({...current,[row.id]:!current[row.id]}))} aria-label={`Ubah ${row.title}`}><i/></button></div>)}</div><div className="settings-card"><div className="setting-row"><div><b>Bahasa antarmuka</b><p>Bahasa yang digunakan dalam aplikasi.</p></div><span className="muted-tag">Indonesia</span></div><div className="setting-row"><div><b>Versi aplikasi</b><p>Arabic Quest · Garden Defense</p></div><span className="muted-tag">1.0.0</span></div></div></>; }

function Teacher({ role, className, setClassName, classGrade, setClassGrade, onCreate }) { return <><PageHeading eyebrow="AREA PENGELOLA" title="Dashboard Guru" description="Kelola kelas dan aktivitas belajar siswa."/>{role==='admin'||role==='teacher'?<div className="form-card"><h2>Buat kelas baru</h2><label>Nama kelas</label><input value={className} onChange={(event)=>setClassName(event.target.value)} placeholder="Contoh: VII A"/><label>Tingkat kelas</label><select value={classGrade} onChange={(event)=>setClassGrade(event.target.value)}>{[7,8,9,10,11,12].map((n)=><option key={n}>{n}</option>)}</select><button className="button-primary" onClick={onCreate}>Buat kelas <Plus size={16}/></button></div>:<div className="empty-state"><ShieldCheck size={36}/><b>Akses guru belum tersedia</b><p>Role guru atau admin diberikan melalui pengaturan Supabase oleh administrator.</p></div>}</>; }
function JoinClass({ code, setCode, onJoin }) { return <><PageHeading eyebrow="BELAJAR BERSAMA" title="Gabung Kelas" description="Masukkan kode kelas yang diberikan oleh guru."/><div className="form-card"><div className="form-illustration">🏫</div><label>Kode kelas</label><input value={code} onChange={(event)=>setCode(event.target.value.toUpperCase())} placeholder="Masukkan kode kelas"/><button className="button-primary" onClick={onJoin}>Gabung kelas <ChevronRight size={16}/></button></div></>; }
function Profile({ name, setName, grade, setGrade, session, onSave }) { return <><PageHeading eyebrow="AKUN PEMAIN" title="Profil Saya" description="Kelola informasi pemain dan tingkat belajar."/><div className="profile-card"><div className="profile-avatar">🧑🏻</div><div><b>{name}</b><small>{session?.user?.email || 'Akun Google'}</small></div></div><div className="form-card"><label>Nama pemain</label><input value={name} onChange={(event)=>setName(event.target.value)} /><label>Tingkat belajar</label><select value={grade} onChange={(event)=>setGrade(Number(event.target.value))}>{[7,8,9,10,11,12].map((n)=><option key={n}>{n}</option>)}</select><button className="button-primary" onClick={onSave}>Simpan perubahan</button>{session&&<button className="button-soft" onClick={()=>db.auth.signOut()}><LogOut size={15}/> Keluar dari akun Google</button>}</div></>; }

function PageHeading({ eyebrow, title, description }) { return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>; }
