import styles from "../loading.module.css";

export default function CreatorProfileLoading() {
  return <main className="page-shell creator-profile-page" aria-busy="true" aria-label="Loading creator profile">
    <div className="page-topline"><span>CREATOR INDEX</span><span>LOADING PROFILE</span></div>
    <div className={styles.profileHero}><div className={`${styles.skeleton} ${styles.profileAvatar}`} /><div className={styles.profileCopy}><div className={`${styles.skeleton} ${styles.line}`} /><div className={`${styles.skeleton} ${styles.line}`} /><div className={`${styles.skeleton} ${styles.line}`} /><div className={`${styles.skeleton} ${styles.line}`} /></div><div className={`${styles.skeleton} ${styles.releaseCount}`} /></div>
    <div className={styles.stats}>{Array.from({ length: 4 }, (_, index) => <div className={`${styles.skeleton} ${styles.stat}`} key={index} />)}</div>
    <div className={`${styles.skeleton} ${styles.sectionLine}`} /><div className={styles.cards}>{Array.from({ length: 3 }, (_, index) => <div className={`${styles.skeleton} ${styles.resource}`} key={index} />)}</div>
  </main>;
}
