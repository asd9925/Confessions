// let express = require('express');
//Install and load lowdb
import express from 'express';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';
import bodyParser from 'body-parser';
import { createServer } from 'http';
import { Server } from 'socket.io';
import 'dotenv/config';

//Initialize the express 'app' object
let app = express();

//Gist configuration
let GITHUB_TOKEN = process.env.GITHUB_TOKEN;
let GIST_ID = 'e1d4f836bfc378180b5b047382c456ca';
let GIST_FILENAME = 'confessions.json';

//Connect to database (lowdb setup)
let defaultData = { confessionsData: [] };
let adapter = new JSONFile('db.json');
let db = new Low(adapter, defaultData);

//Initialize/read database
db.read().then(() => {
    console.log('Database intialized');
})

//Initialize the express 'app' object 2 (serve static file)
app.use('/', express.static('public'));

//To parse JSON (serve static file)
app.use(express.json());

//Route listening for a post request
app.post('/newData', (request, response) => {
    console.log(request.body);
    let obj = {
        msg: request.body.msg
    }
    //Add value to database
    db.data.confessionsData.push(obj);
    db.write()
        .then(() => {
            response.json({ task: "success" });
        });
});

//Initialize HTTP server
//let http = import('http');
// let server = http.createServer(app);
let server = createServer(app);
let port = process.env.PORT || 3000;
server.listen(port, () => {
    console.log('Server listening at port:' + port);
});

//Initialize socket.io
// let io = require('socket.io');
let io = new Server(server);

//Listen for individual clients to connect
io.sockets.on('connection', function (socket) {
    console.log('A new client has entered:' + socket.id);

    //Listen for a message named 'msg' from this client
    socket.on('msg', function (data) {
        console.log('Received a msg event');
        console.log(data);

        //Save confessions locally to db.json
        let obj = {
            msg: data.msg
        }
        db.data.confessionsData.push(obj);
        db.write()
            .then(() => {
                console.log('Saved to database')

                //Send a response to ALL clients
                io.sockets.emit('msg', data);

                //Update Gist with new confession
                return fetch('https://api.github.com/gists/' + GIST_ID, {
                    headers: {
                        'Authorization': 'token ' + GITHUB_TOKEN,
                        'Accept': 'application/vnd.github.v3+json'
                    }
                });
            })
            .then(response => response.json())
            .then(gist => {
                //Parse existing gist content
                let content = gist.files[GIST_FILENAME].content;
                let gistData = JSON.parse(content);

                //Add new confession
                gistData.confessionsData.push(obj);

                //Write back to Gist
                return fetch('https://api.github.com/gists/' + GIST_ID, {
                    method: 'PATCH',
                    headers: {
                        'Authorization': 'token ' + GITHUB_TOKEN,
                        'Accept': 'application/vnd.github.v3+json',
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        files: {
                            [GIST_FILENAME]: {
                                content: JSON.stringify(gistData)
                            }
                        }
                    })
                });
            })
            .then(() => {
                console.log('Confession saved to Gist');
            })
            .catch(err => {
                console.error('Error saving confession to Gist:', err);
            });
    });

    //Listen for this client to disconnect
    socket.on('disconnect', function () {
        console.log('A client has disconnected: ' + socket.id);
    });
});

//Route to get all confessions
app.get('/getData', (request, response) => {
    //Read current data from Gist
    fetch('https://api.github.com/gists/' + GIST_ID, {
        headers: {
            'Authorization': 'token' + GITHUB_TOKEN,
            'Accept': 'application/vnd.github.v3+json'
        }
    })
        .then(response => response.json())
        .then(gist => {
            let content = gist.files[GIST_FILENAME].content;
            let gistData = JSON.parse(content);

            //Send all previous confessions to client
            response.json({ data: gistData.confessionsData })
        })
        .catch(error => {
            console.error('Error loading confessions from Gist:', error);
        })

});


// app.listen(3000,() => {
//     console.log('listening at localhost:3000');
// });