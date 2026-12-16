# Runs on the test phone, as root, after every boot. Its name lookups lead nowhere on
# purpose (see android.sh), but each took 20 s to give up, and Playwright waits for
# the page's "load", map tiles included. Refused, they fail at once.
for t in iptables ip6tables; do
	for p in udp tcp; do
		$t -C OUTPUT -p $p --dport 53 -j REJECT 2> /dev/null || $t -I OUTPUT -p $p --dport 53 -j REJECT
	done
done
