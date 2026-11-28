import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPreferenceProfile,affinity,rankedArtistCohort,scoreCandidate} from '../app/src/discovery/adaptive-ranking.mjs';
import {selectNext} from '../app/src/taste.mjs';
import {mergeRelatedArtists,relatedMembershipChanged} from '../app/src/discovery/graph.mjs';
import {likedArtistLanes} from '../app/src/discovery-personalization.mjs';
const track=(id,artist,genre,mood='Fresh')=>({id,artist,genre,mood});
test('normalized evidence folds accents and case, ignores placeholders, and recovers known metadata',()=>{
 const h=[{id:'1',action:'like',artist:'Beyoncé',genre:'Rock',mood:'Unknown'},
 {id:'2',action:'pass',artist:'Beyonce',genre:'rock',context:'search'},
 {id:'3',action:'like',artist:'Unknown artist',genre:'all'},
 {id:'4',action:'skip',artist:'Fake',genre:'jazz'}];
 const p=buildPreferenceProfile(h,[track('3','New voice','Pop','Dreamy')]);
 assert.equal(p.artists.size,2);assert.equal(p.artists.get('beyonce').keeps,1);
 assert.equal(p.artists.get('beyonce').passes,1);assert.ok(affinity(p.artists.get('beyonce'))>0);
 assert.ok(p.genres.has('rock'));assert.ok(p.genres.has('pop'));assert.ok(p.moods.has('dreamy'));
 assert.ok(!p.genres.has('all'));assert.ok(!p.moods.has('unknown'));assert.ok(!p.artists.has('fake'));
});
test('strong recent preferences outweigh old passes while search and challenge decisions are discounted',()=>{
 const old=Array.from({length:6},(_,i)=>({id:'old'+i,action:'pass',genre:'rock'}));
 const gap=Array.from({length:200},(_,i)=>({id:'gap'+i,action:'pass',genre:'pop'}));
 const recent=Array.from({length:6},(_,i)=>({id:'new'+i,action:'like',genre:'rock'}));
 const p=buildPreferenceProfile([...old,...gap,...recent]);
 assert.ok(affinity(p.genres.get('rock'))>0);
 assert.ok(affinity(p.genres.get('pop'))<0);
});
test('familiar and explore modes score genuine known and novel genre evidence differently',()=>{
 const p=buildPreferenceProfile(Array.from({length:15},(_,i)=>({id:'h'+i,action:'like',genre:'rock',artist:'Band'})));
 const known=track('x','Different voice','rock'),fresh=track('y','Other voice','jazz'),unknown=track('z','Third voice','unknown');
 assert.ok(scoreCandidate(known,p,{mode:'familiar'})>scoreCandidate(fresh,p,{mode:'familiar'}));
 assert.ok(scoreCandidate(fresh,p,{mode:'explore'})>scoreCandidate(known,p,{mode:'explore'}));
 assert.ok(scoreCandidate(fresh,p,{mode:'explore'})>scoreCandidate(unknown,p,{mode:'explore'}));
 assert.equal(scoreCandidate(known,p,{searching:true}),scoreCandidate(fresh,p,{searching:true}));
});
test('artist cohort is independent of catalog volume and excludes repeat decisions',()=>{
 const pool=[...Array.from({length:100},(_,i)=>track('a'+i,'One artist','pop')),track('b','Two','pop'),track('c','Three','pop')];
 const p=buildPreferenceProfile([]);
 const cohort=rankedArtistCohort(pool,p,{},()=>0);
 assert.equal(cohort.length,3);assert.equal(new Set(cohort.map(x=>x.track.artist)).size,3);
 assert.equal(selectNext(pool,[{id:'a0',action:'pass'}],'all',()=>0).id,'b','negative evidence on the known artist favors a different voice');
 assert.equal(selectNext(pool.slice(0,100),[{id:'a0',action:'pass'}],'all',()=>0).id,'a1','fallback still excludes the rated recording');
});
test('full graph accepts new neighbors at the same size and ignores reordered duplicates',()=>{
 const initial=Array.from({length:90},(_,i)=>({artist:'Artist '+i}));
 const next=mergeRelatedArtists(initial,[{artist:'Unknown Mortal Orchestra'}],[],'New parent');
 assert.equal(next.length,90);assert.ok(relatedMembershipChanged(initial,next));
 assert.ok(next.some(x=>x.artist==='Unknown Mortal Orchestra'));
 assert.equal(relatedMembershipChanged(next,[...next].reverse()),false);
});
test('liked artist requests account for negative evidence instead of raw keep count alone',()=>{
 const h=[{id:'a',artist:'A',action:'like'},{id:'b',artist:'A',action:'like'},...Array.from({length:7},(_,i)=>({id:'p'+i,artist:'A',action:'pass'})),{id:'c',artist:'B',action:'like'}];
 assert.equal(likedArtistLanes(h)[0].artist,'B');
});
