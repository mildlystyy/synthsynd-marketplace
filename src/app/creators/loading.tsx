"use client";

import styles from "./loading.module.css";

export default function CreatorsLoading() {
  return <main className="page-shell" aria-busy="true" aria-label="Loading creator directory">
    <div className="page-topline"><span>PEOPLE / THE CREATOR INDEX</span><span>LOADING PROFILES</span></div>
    <div className={styles.heading}><div className={`${styles.skeleton} ${styles.line} ${styles.lineShort}`} /><div className={`${styles.skeleton} ${styles.line} ${styles.lineLong}`} /><div className={`${styles.skeleton} ${styles.line} ${styles.lineCopy}`} /></div>
    <div className={styles.toolbar}><div className={`${styles.skeleton} ${styles.search}`} /><div className={`${styles.skeleton} ${styles.count}`} /></div>
    <div className={styles.grid}>{Array.from({ length: 6 }, (_, index) => <div className={styles.creatorCard} key={index}><div className={`${styles.skeleton} ${styles.avatar}`} /><div className={styles.copy}><div className={`${styles.skeleton} ${styles.line}`} /><div className={`${styles.skeleton} ${styles.line}`} /><div className={`${styles.skeleton} ${styles.line}`} /></div></div>)}</div>
  </main>;
}
