/** Earned minus spent: 10 per class, 50 per referral, 100 per finished challenge, plus bonuses and redemptions. */
export async function balance(t:any,account:number):Promise<number>{
 const [r]=await t`select (10*(select count(*) from bookings where account=${account} and status='Attended')
 +50*(select count(*) from referrals where referrer=${account})
 +100*(select count(*) from challenges c where c.account=${account} and (select count(*) from bookings b join sessions s on s.id=b.session where b.account=c.account and b.status='Attended' and s.starts>=c.joined)>=c.goal)
 +(select coalesce(sum(points),0) from rewards where account=${account}))::int total`
 return Math.max(0,r.total)
}
